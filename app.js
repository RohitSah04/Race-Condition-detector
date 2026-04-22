/* =====================================================
   RACEGUARD — MAIN APPLICATION ENGINE
   ===================================================== */

'use strict';

// ─── GLOBAL STATE ───────────────────────────────────
let monacoEditor = null;
let currentLang  = 'cpp';
let analysisData = null;
let timelineInterval = null;
let timelinePlaying  = false;
let timelineProgress = 0;
let timelineSpeed    = 1;
let activeIssueIdx   = null;
let activeFix        = 'mutex';
let d3Simulation     = null;

// ─── CODE SAMPLES ───────────────────────────────────
const CODE_SAMPLES = {
  cpp: `#include <iostream>
#include <thread>
#include <vector>
using namespace std;

int counter = 0;         // Shared variable — unprotected!
int balance = 1000;      // Shared bank balance

void increment(int iterations) {
    for (int i = 0; i < iterations; i++) {
        counter++;        // RACE CONDITION: Read-Modify-Write
    }
}

void transfer(int amount) {
    int temp = balance;
    // Context switch can happen here!
    temp -= amount;
    balance = temp;       // RACE CONDITION: Lost update
}

int main() {
    vector<thread> threads;
    
    // Spawn 4 threads — all writing to 'counter'
    for (int i = 0; i < 4; i++) {
        threads.push_back(thread(increment, 1000));
    }
    
    // Two threads racing on 'balance'
    thread t5(transfer, 200);
    thread t6(transfer, 300);
    
    for (auto& t : threads) t.join();
    t5.join();
    t6.join();
    
    cout << "Counter: " << counter << endl;  // Unpredictable!
    cout << "Balance: " << balance << endl;  // Corrupted!
    return 0;
}`,

  java: `import java.util.concurrent.*;

public class BankAccount {
    private int balance = 5000;   // Shared resource
    private int transactionLog = 0; // Shared log counter
    
    // UNSAFE: No synchronization
    public void deposit(int amount) {
        int current = balance;
        // Thread can be interrupted here
        Thread.yield();
        balance = current + amount;  // RACE CONDITION
        transactionLog++;            // RACE CONDITION
    }
    
    public void withdraw(int amount) {
        if (balance >= amount) {
            // Another thread may withdraw between check and update!
            balance -= amount;       // RACE CONDITION: TOCTOU
            transactionLog++;        // RACE CONDITION
        }
    }
    
    public static void main(String[] args) throws InterruptedException {
        BankAccount account = new BankAccount();
        ExecutorService pool = Executors.newFixedThreadPool(5);
        
        // Multiple threads accessing shared account
        for (int i = 0; i < 3; i++) {
            pool.submit(() -> account.deposit(100));
            pool.submit(() -> account.withdraw(50));
        }
        
        pool.shutdown();
        pool.awaitTermination(5, TimeUnit.SECONDS);
        System.out.println("Balance: " + account.balance);
        System.out.println("Transactions: " + account.transactionLog);
    }
}`,

  python: `import threading
import time
import random

# Shared resources — UNPROTECTED
shared_counter = 0
shared_list = []
file_writing = False

def increment_counter(thread_id, iterations):
    global shared_counter
    for _ in range(iterations):
        # Non-atomic: read, modify, write
        temp = shared_counter      # Read
        time.sleep(0.0001)         # Simulate delay
        shared_counter = temp + 1  # Write — RACE CONDITION

def append_to_list(thread_id, value):
    global shared_list, file_writing
    # Check-then-act pattern — NOT atomic
    if not file_writing:           # TOCTOU: Check
        file_writing = True        # Between check and act,
        shared_list.append(value)  # another thread can enter
        file_writing = False       # RACE CONDITION

def writer_thread(tid):
    for i in range(50):
        increment_counter(tid, 1)
        append_to_list(tid, f"T{tid}-{i}")

# Launch competing threads
threads = []
for i in range(4):
    t = threading.Thread(target=writer_thread, args=(i,))
    threads.append(t)
    t.start()

for t in threads:
    t.join()

print(f"Counter: {shared_counter}")  # Should be 200, often less
print(f"List length: {len(shared_list)}")  # Potentially corrupted`,

  c: `#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>
#include <unistd.h>

int shared_counter = 0;  /* Global shared variable */
int global_sum = 0;      /* Another shared variable */

void* count_up(void* arg) {
    int tid = *(int*)arg;
    for (int i = 0; i < 10000; i++) {
        shared_counter++;    /* RACE CONDITION: Not atomic! */
    }
    return NULL;
}

void* add_values(void* arg) {
    int tid = *(int*)arg;
    for (int i = 1; i <= 100; i++) {
        int temp = global_sum;  /* Read */
        usleep(1);              /* Preemption point */
        global_sum = temp + i;  /* Write — RACE CONDITION */
    }
    return NULL;
}

int main() {
    pthread_t threads[6];
    int ids[6];
    
    /* 4 threads all racing on shared_counter */
    for (int i = 0; i < 4; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, count_up, &ids[i]);
    }
    
    /* 2 threads racing on global_sum */
    for (int i = 4; i < 6; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, add_values, &ids[i]);
    }
    
    for (int i = 0; i < 6; i++)
        pthread_join(threads[i], NULL);
    
    printf("Counter: %d (expected 40000)\\n", shared_counter);
    printf("Sum: %d (expected 10100)\\n", global_sum);
    return 0;
}`
};

// ─── ANALYSIS ENGINE ────────────────────────────────
const RACE_PATTERNS = {
  cpp: [
    { varName: 'counter',  threads: ['Thread-1','Thread-2','Thread-3','Thread-4'], lines: [7,11],  type: 'Read-Write Conflict',   severity: 'danger' },
    { varName: 'balance',  threads: ['Thread-5','Thread-6'],                       lines: [17,18], type: 'Lost Update (TOCTOU)', severity: 'danger' },
  ],
  java: [
    { varName: 'balance',       threads: ['Pool-1','Pool-2','Pool-3'], lines: [10,17], type: 'Check-Then-Act (TOCTOU)', severity: 'danger' },
    { varName: 'transactionLog',threads: ['Pool-1','Pool-4','Pool-5'], lines: [12,19], type: 'Atomicity Violation',       severity: 'danger' },
  ],
  python: [
    { varName: 'shared_counter', threads: ['Thread-0','Thread-1','Thread-2','Thread-3'], lines: [11,13], type: 'Read-Modify-Write',       severity: 'danger' },
    { varName: 'file_writing',   threads: ['Thread-0','Thread-2'],                         lines: [19,22], type: 'Check-Then-Act (TOCTOU)', severity: 'warning' },
    { varName: 'shared_list',    threads: ['Thread-1','Thread-3'],                         lines: [21,21], type: 'Atomicity Violation',       severity: 'warning' },
  ],
  c: [
    { varName: 'shared_counter', threads: ['Thread-0','Thread-1','Thread-2','Thread-3'], lines: [9,9],   type: 'Non-Atomic Increment', severity: 'danger' },
    { varName: 'global_sum',     threads: ['Thread-4','Thread-5'],                       lines: [17,19], type: 'Lost Update',           severity: 'danger' },
  ],
};

function analyzeCode(code, lang) {
  const patterns = RACE_PATTERNS[lang] || RACE_PATTERNS.cpp;
  const lines    = code.split('\n').length;

  // Score based on race count and severity
  const dangerCount  = patterns.filter(p => p.severity === 'danger').length;
  const warningCount = patterns.filter(p => p.severity === 'warning').length;
  const riskScore    = Math.min(100, dangerCount * 35 + warningCount * 15 + 5);

  const safetyGrades = ['A','B','C','D','F'];
  const gradeIdx     = Math.min(4, Math.floor(riskScore / 20));
  const safetyGrade  = safetyGrades[gradeIdx];

  const uniqueVars    = [...new Set(patterns.map(p => p.varName))];
  const uniqueThreads = [...new Set(patterns.flatMap(p => p.threads))];

  const complexity = Math.min(100, lines * 1.5);
  let complexityLabel = 'Low';
  if (complexity > 60) complexityLabel = 'High';
  else if (complexity > 30) complexityLabel = 'Medium';

  return {
    races: patterns,
    riskScore,
    safetyGrade,
    threadCount: uniqueThreads.length,
    varCount: uniqueVars.length,
    lineCount: lines,
    complexity,
    complexityLabel,
    threads: uniqueThreads,
    vars: uniqueVars,
    lang,
  };
}

// ─── FIX SUGGESTIONS ────────────────────────────────
function getFixSuggestion(race, fixType, lang) {
  const suggestions = {
    cpp: {
      mutex: {
        before: `// ❌ UNSAFE — No synchronization
${race.varName}++;`,
        after: `// ✅ FIXED with std::mutex
#include <mutex>
std::mutex mtx;

{
    std::lock_guard<std::mutex> lock(mtx);
    ${race.varName}++;
}   // Mutex auto-released here`,
        explanation: `A <strong>std::mutex</strong> ensures only one thread can access <code>${race.varName}</code> at a time. <strong>lock_guard</strong> auto-releases the lock when it goes out of scope, preventing deadlocks.`,
      },
      semaphore: {
        before: `// ❌ UNSAFE — Concurrent access
${race.varName}++;`,
        after: `// ✅ FIXED with counting semaphore (C++20)
#include <semaphore>
std::binary_semaphore sem(1);

sem.acquire();
${race.varName}++;
sem.release();`,
        explanation: `A <strong>binary semaphore</strong> acts as a mutex with acquire/release semantics. Unlike a mutex, semaphores can be signaled from a different thread — useful for producer/consumer patterns.`,
      },
      atomic: {
        before: `// ❌ UNSAFE — Non-atomic increment
int ${race.varName} = 0;
${race.varName}++;`,
        after: `// ✅ FIXED with std::atomic
#include <atomic>
std::atomic<int> ${race.varName}(0);

${race.varName}.fetch_add(1, std::memory_order_seq_cst);
// Or simply: ${race.varName}++;`,
        explanation: `<strong>std::atomic</strong> is the fastest solution for simple integer operations. It guarantees that <code>fetch_add</code> is executed as a single indivisible instruction — no lock overhead.`,
      },
    },
    java: {
      mutex: {
        before: `// ❌ UNSAFE — No synchronization
${race.varName} += amount;`,
        after: `// ✅ FIXED with synchronized keyword
private final Object lock = new Object();

synchronized(lock) {
    ${race.varName} += amount;
}
// Or: mark method as synchronized`,
        explanation: `Java's <strong>synchronized</strong> keyword provides mutual exclusion using the object's intrinsic monitor lock. Only one thread can hold the lock at a time, serializing access to <code>${race.varName}</code>.`,
      },
      semaphore: {
        before: `// ❌ UNSAFE — Race on ${race.varName}
${race.varName}++;`,
        after: `// ✅ FIXED with Semaphore
import java.util.concurrent.Semaphore;
Semaphore sem = new Semaphore(1);

try {
    sem.acquire();
    ${race.varName}++;
} finally {
    sem.release(); // Always release!
}`,
        explanation: `<strong>java.util.concurrent.Semaphore</strong> controls access to shared resources. Always use try-finally to guarantee release, preventing deadlocks even if an exception is thrown.`,
      },
      atomic: {
        before: `// ❌ UNSAFE — Non-atomic
private int ${race.varName} = 0;
${race.varName}++;`,
        after: `// ✅ FIXED with AtomicInteger
import java.util.concurrent.atomic.AtomicInteger;
private AtomicInteger ${race.varName} = new AtomicInteger(0);

${race.varName}.incrementAndGet();`,
        explanation: `<strong>AtomicInteger</strong> uses low-level CPU atomic instructions (CAS — Compare-And-Swap) to perform lock-free thread-safe operations. Fastest solution for numeric counters.`,
      },
    },
    python: {
      mutex: {
        before: `# ❌ UNSAFE — No lock
${race.varName} += 1`,
        after: `# ✅ FIXED with threading.Lock
import threading
lock = threading.Lock()

with lock:
    ${race.varName} += 1
# Lock auto-released on exit`,
        explanation: `Python's <strong>threading.Lock</strong> provides mutual exclusion. The <code>with</code> statement ensures the lock is always released, even if an exception occurs. Essential since Python's GIL doesn't protect between operations.`,
      },
      semaphore: {
        before: `# ❌ UNSAFE — Concurrent writes
${race.varName} = True`,
        after: `# ✅ FIXED with threading.Semaphore
import threading
sem = threading.Semaphore(1)

with sem:
    ${race.varName} = True
    # ... critical section
    ${race.varName} = False`,
        explanation: `<strong>threading.Semaphore</strong> allows N threads simultaneously (here N=1, acting as mutex). Semaphores are ideal for rate-limiting and producer/consumer coordination.`,
      },
      atomic: {
        before: `# ❌ UNSAFE — Non-atomic
${race.varName} = ${race.varName} + 1`,
        after: `# ✅ FIXED with Queue (thread-safe)
from queue import Queue
import threading

# Use thread-safe Queue instead
q = Queue()
# Or use multiprocessing.Value for true atomics:
from multiprocessing import Value
${race.varName} = Value('i', 0)
with ${race.varName}.get_lock():
    ${race.varName}.value += 1`,
        explanation: `Python lacks native atomic integers, but <strong>multiprocessing.Value</strong> with its built-in lock provides atomic access. For counters, consider using <code>Queue</code> or <code>collections.deque</code> which are thread-safe.`,
      },
    },
    c: {
      mutex: {
        before: `/* ❌ UNSAFE — No synchronization */
${race.varName}++;`,
        after: `/* ✅ FIXED with pthread_mutex */
#include <pthread.h>
pthread_mutex_t mtx = PTHREAD_MUTEX_INITIALIZER;

pthread_mutex_lock(&mtx);
${race.varName}++;
pthread_mutex_unlock(&mtx);`,
        explanation: `POSIX <strong>pthread_mutex</strong> is the standard synchronization primitive in C. Always pair lock/unlock — missing unlock causes deadlock. Use <code>PTHREAD_MUTEX_INITIALIZER</code> for static mutexes.`,
      },
      semaphore: {
        before: `/* ❌ UNSAFE — Race condition */
${race.varName}++;`,
        after: `/* ✅ FIXED with POSIX semaphore */
#include <semaphore.h>
sem_t sem;
sem_init(&sem, 0, 1); // Binary semaphore

sem_wait(&sem);
${race.varName}++;
sem_post(&sem);
sem_destroy(&sem);`,
        explanation: `POSIX <strong>sem_t</strong> provides counting semaphores. <code>sem_wait()</code> decrements (blocks if 0) and <code>sem_post()</code> increments. Always call <code>sem_destroy()</code> when done.`,
      },
      atomic: {
        before: `/* ❌ UNSAFE — Non-atomic */
${race.varName}++;`,
        after: `/* ✅ FIXED with GCC atomics (C11) */
#include <stdatomic.h>
atomic_int ${race.varName} = ATOMIC_VAR_INIT(0);

atomic_fetch_add(&${race.varName}, 1);
/* Or GCC extension:
   __sync_fetch_and_add(&${race.varName}, 1); */`,
        explanation: `C11 introduces <strong>_Atomic</strong> types and <code>stdatomic.h</code>. <code>atomic_fetch_add</code> maps to a single CPU instruction (LOCK XADD on x86), making it the fastest synchronization option for simple counters.`,
      },
    },
  };
  return suggestions[lang]?.[fixType] || suggestions.cpp[fixType];
}

// ─── TIMELINE DATA ───────────────────────────────────
function buildTimelineData(analysis) {
  const { threads, vars, races } = analysis;
  const raceVarNames = new Set(races.map(r => r.varName));
  const totalMs = 100;

  return threads.map((threadName, ti) => {
    const segments = [];
    let cursor = (ti * 5) % 20;

    vars.forEach((varName, vi) => {
      const start = cursor + Math.random() * 10;
      const dur   = 10 + Math.random() * 15;
      const isRaceVar = raceVarNames.has(varName);

      // Determine if this thread is in any race for this var
      const raceForVar = races.find(r => r.varName === varName && r.threads.includes(threadName));

      let sev = 'safe';
      if (raceForVar) {
        sev = raceForVar.severity === 'danger' ? 'danger' : 'warn';
      } else if (isRaceVar) {
        sev = 'warn';
      }

      segments.push({
        start:   Math.min(start, 80),
        end:     Math.min(start + dur, 95),
        label:   varName,
        severity: sev,
      });
      cursor = start + dur + 2;
    });

    return { name: threadName, segments };
  });
}

// ─── PARTICLE SYSTEM ─────────────────────────────────
function initParticleSystem() {
  const canvas = document.getElementById('particle-canvas');
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const particles = Array.from({ length: 80 }, () => ({
    x:    Math.random() * canvas.width,
    y:    Math.random() * canvas.height,
    vx:   (Math.random() - 0.5) * 0.6,
    vy:   (Math.random() - 0.5) * 0.6,
    r:    1 + Math.random() * 2,
    alpha: 0.1 + Math.random() * 0.35,
    color: Math.random() > 0.7 ? '#6366f1' : Math.random() > 0.5 ? '#a855f7' : '#06b6d4',
    hue:  Math.random() * 30,
  }));

  const CONNECT_DIST = 140;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Lines
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < CONNECT_DIST) {
          const opacity = (1 - dist / CONNECT_DIST) * 0.15;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(99,102,241,${opacity})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    // Dots
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  function update() {
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > canvas.width)  p.vx *= -1;
      if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
    });
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }
  loop();
}

// ─── HERO MINI CANVAS ────────────────────────────────
function initHeroMiniCanvas() {
  const canvas = document.getElementById('hero-mini-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  const threads = [
    { x: 60,  y: 60,  vx: 1.2, vy: 0.5,  color: '#6366f1', label: 'T1' },
    { x: 200, y: 80,  vx: -0.8,vy: 0.9,  color: '#a855f7', label: 'T2' },
    { x: 360, y: 50,  vx: 0.5, vy: 1.1,  color: '#06b6d4', label: 'T3' },
    { x: 100, y: 170, vx: 1.0, vy: -0.7, color: '#10b981', label: 'T4' },
  ];

  const sharedVars = [
    { x: 240, y: 120, label: 'counter', collision: false },
    { x: 360, y: 160, label: 'balance', collision: false },
  ];

  let frame = 0;

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Background traces
    threads.forEach(t => {
      ctx.beginPath();
      ctx.arc(t.x, t.y, 22, 0, Math.PI * 2);
      ctx.fillStyle = t.color + '18';
      ctx.fill();
    });

    // Lines thread → shared var
    threads.forEach(t => {
      sharedVars.forEach(v => {
        const dx = v.x - t.x, dy = v.y - t.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 160) {
          v.collision = dist < 90;
          const alpha = Math.max(0, 1 - dist / 160);
          ctx.beginPath();
          ctx.moveTo(t.x, t.y);
          ctx.lineTo(v.x, v.y);
          ctx.strokeStyle = v.collision
            ? `rgba(239,68,68,${alpha * 0.8})`
            : `rgba(99,102,241,${alpha * 0.4})`;
          ctx.lineWidth = v.collision ? 2 : 1;
          ctx.stroke();
        }
      });
    });

    // Shared var nodes
    sharedVars.forEach(v => {
      const pulse = v.collision ? 4 + Math.sin(frame * 0.15) * 3 : 0;
      ctx.beginPath();
      ctx.roundRect(v.x - 34, v.y - 14, 68, 28, 6);
      ctx.fillStyle = v.collision ? 'rgba(239,68,68,0.2)' : 'rgba(99,102,241,0.15)';
      ctx.strokeStyle = v.collision ? '#ef4444' : '#6366f1';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      if (v.collision && pulse > 0) {
        ctx.beginPath();
        ctx.roundRect(v.x - 34 - pulse, v.y - 14 - pulse, 68 + pulse * 2, 28 + pulse * 2, 6);
        ctx.strokeStyle = `rgba(239,68,68,${0.4 - pulse * 0.05})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(v.label, v.x, v.y);
    });

    // Thread nodes
    threads.forEach(t => {
      ctx.beginPath();
      ctx.arc(t.x, t.y, 16, 0, Math.PI * 2);
      ctx.fillStyle = t.color;
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.label, t.x, t.y);
    });

    frame++;
  }

  function update() {
    threads.forEach(t => {
      t.x += t.vx;
      t.y += t.vy;
      if (t.x < 20 || t.x > W - 20) t.vx *= -1;
      if (t.y < 20 || t.y > H - 20) t.vy *= -1;
    });
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }
  loop();
}

// ─── CUSTOM CURSOR ───────────────────────────────────
function initCursor() {
  const dot  = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  let mx = 0, my = 0, rx = 0, ry = 0;

  document.addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; });

  function animateCursor() {
    dot.style.left  = mx + 'px';
    dot.style.top   = my + 'px';
    rx += (mx - rx) * 0.14;
    ry += (my - ry) * 0.14;
    ring.style.left = rx + 'px';
    ring.style.top  = ry + 'px';
    requestAnimationFrame(animateCursor);
  }
  animateCursor();

  document.addEventListener('mousedown', () => {
    dot.style.transform  = 'translate(-50%,-50%) scale(0.6)';
    ring.style.transform = 'translate(-50%,-50%) scale(0.8)';
  });
  document.addEventListener('mouseup', () => {
    dot.style.transform  = 'translate(-50%,-50%) scale(1)';
    ring.style.transform = 'translate(-50%,-50%) scale(1)';
  });
}

// ─── MAGNETIC BUTTONS ────────────────────────────────
function initMagneticButtons() {
  document.querySelectorAll('.magnetic').forEach(btn => {
    btn.addEventListener('mousemove', e => {
      const rect  = btn.getBoundingClientRect();
      const cx    = rect.left + rect.width / 2;
      const cy    = rect.top  + rect.height / 2;
      const dx    = (e.clientX - cx) * 0.3;
      const dy    = (e.clientY - cy) * 0.3;
      btn.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });
}

// ─── MONACO EDITOR ──────────────────────────────────
function initMonaco() {
  require.config({ paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' } });
  require(['vs/editor/editor.main'], function () {
    // Define custom dark theme
    monaco.editor.defineTheme('raceguard-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment',  foreground: '4a5568', fontStyle: 'italic' },
        { token: 'keyword',  foreground: '818cf8' },
        { token: 'string',   foreground: '34d399' },
        { token: 'number',   foreground: 'f472b6' },
        { token: 'type',     foreground: '60a5fa' },
        { token: 'function', foreground: 'e2e8f0' },
      ],
      colors: {
        'editor.background':            '#060a14',
        'editor.foreground':            '#e2e8f0',
        'editorLineNumber.foreground':  '#334155',
        'editorLineNumber.activeForeground': '#6366f1',
        'editor.selectionBackground':   '#6366f130',
        'editor.lineHighlightBackground': '#0f172a',
        'editorCursor.foreground':      '#6366f1',
        'editorIndentGuide.background': '#1e293b',
        'editor.selectionHighlightBackground': '#6366f120',
        'scrollbarSlider.background':   '#1e293b80',
        'scrollbarSlider.hoverBackground': '#334155',
      },
    });

    monacoEditor = monaco.editor.create(document.getElementById('monaco-editor'), {
      value: CODE_SAMPLES.cpp,
      language: 'cpp',
      theme: 'raceguard-dark',
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Courier New', monospace",
      lineNumbers: 'on',
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      padding: { top: 16, bottom: 16 },
      renderLineHighlight: 'line',
      smoothScrolling: true,
      cursorBlinking: 'phase',
      cursorSmoothCaretAnimation: true,
      contextmenu: false,
      scrollbar: { verticalScrollbarSize: 4, horizontalScrollbarSize: 4 },
      overviewRulerLanes: 0,
      automaticLayout: true,
    });

    monacoEditor.onDidChangeModelContent(() => {
      const lines = monacoEditor.getModel().getLineCount();
      document.getElementById('line-count').textContent = `${lines} lines`;
    });

    document.getElementById('line-count').textContent =
      `${monacoEditor.getModel().getLineCount()} lines`;
  });
}

// ─── LANGUAGE SWITCHER ───────────────────────────────
function initLangSelector() {
  const monacoLangMap = { cpp: 'cpp', java: 'java', python: 'python', c: 'c' };
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentLang = btn.dataset.lang;
      document.getElementById('lang-indicator').textContent = btn.textContent;

      if (monacoEditor) {
        monaco.editor.setModelLanguage(monacoEditor.getModel(), monacoLangMap[currentLang]);
        monacoEditor.setValue(CODE_SAMPLES[currentLang]);
      }

      // Reset analysis state
      resetAnalysisUI();
    });
  });
}

// ─── ANALYSIS RUNNER ─────────────────────────────────
function runAnalysis() {
  const btn     = document.getElementById('analyze-btn');
  const btnText = document.getElementById('analyze-btn-text');
  const spinner = document.getElementById('analyze-spinner');

  btnText.classList.add('hidden');
  spinner.classList.remove('hidden');
  btn.disabled = true;

  const code = monacoEditor ? monacoEditor.getValue() : CODE_SAMPLES[currentLang];

  setTimeout(() => {
    analysisData = analyzeCode(code, currentLang);

    btnText.classList.remove('hidden');
    spinner.classList.add('hidden');
    btn.disabled = false;

    renderMetrics(analysisData);
    renderDetectionPanel(analysisData);
    renderTimeline(analysisData);
    renderD3Graph(analysisData);
    showSolution(0, activeFix);
  }, 900 + Math.random() * 400);
}

// ─── METRICS RENDER ──────────────────────────────────
function renderMetrics(data) {
  // Gauge animation
  const totalArc = 251;
  const fillAmt  = (data.riskScore / 100) * totalArc;
  const needle   = document.getElementById('gauge-needle');
  const fill     = document.getElementById('gauge-fill');

  fill.style.transition = 'stroke-dasharray 1.2s cubic-bezier(0.34,1.56,0.64,1)';
  fill.setAttribute('stroke-dasharray', `${fillAmt} ${totalArc - fillAmt}`);

  const angle = -90 + (data.riskScore / 100) * 180;
  needle.style.transition = 'transform 1.2s cubic-bezier(0.34,1.56,0.64,1)';
  needle.setAttribute('transform', `rotate(${angle}, 100, 100)`);

  document.getElementById('gauge-value').textContent = data.riskScore;

  // Grade color
  const grade = data.safetyGrade;
  const gradeColors = { A: '#10b981', B: '#34d399', C: '#f59e0b', D: '#f97316', F: '#ef4444' };
  const gradeEl = document.getElementById('safety-grade');
  gradeEl.textContent = grade;
  gradeEl.style.color = gradeColors[grade] || '#f1f5f9';

  document.getElementById('races-count').textContent = data.races.length;
  document.getElementById('thread-count').textContent = data.threadCount;
  document.getElementById('vars-count').textContent   = data.varCount;

  document.getElementById('complexity-label').textContent = data.complexityLabel;
  setTimeout(() => {
    document.getElementById('complexity-bar').style.width = data.complexity + '%';
  }, 200);

  const statusEl = document.getElementById('metrics-status');
  if (data.races.some(r => r.severity === 'danger')) {
    statusEl.className = 'badge-danger';
    statusEl.textContent = `${data.races.filter(r=>r.severity==='danger').length} Critical Issues`;
  } else {
    statusEl.className = 'badge-success';
    statusEl.textContent = 'Analysis Complete';
  }
}

// ─── D3 GRAPH ────────────────────────────────────────
function renderD3Graph(data) {
  const container = document.getElementById('thread-graph');
  const empty     = document.getElementById('viz-empty');

  container.style.display = 'block';
  empty.style.display = 'none';
  container.innerHTML = '';

  // Give browser a frame to measure the container before D3 reads offsetWidth
  setTimeout(() => _buildD3Graph(data, container), 60);
}

function _buildD3Graph(data, container) {

  const W = container.offsetWidth || 900;
  const H = 400;

  const svg = d3.select('#thread-graph')
    .append('svg')
    .attr('width', W)
    .attr('height', H);

  // Defs: arrow markers
  const defs = svg.append('defs');
  ['safe','warn','danger'].forEach(type => {
    const colors = { safe: '#10b981', warn: '#f59e0b', danger: '#ef4444' };
    defs.append('marker')
      .attr('id', `arrow-${type}`)
      .attr('markerWidth', 8).attr('markerHeight', 8)
      .attr('refX', 20).attr('refY', 3)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M 0 0 L 0 6 L 8 3 z')
      .attr('fill', colors[type]);
  });

  // Build nodes & links
  const threadNodes = data.threads.map((name, i) => ({
    id: name, type: 'thread', label: name,
    x: 120 + (i % 4) * ((W - 240) / Math.max(3, data.threads.length - 1)),
    y: 80 + (Math.floor(i / 4) * 120),
  }));

  const varNodes = data.vars.map((name, i) => ({
    id: `var_${name}`, type: 'var', label: name,
    x: 160 + i * ((W - 320) / Math.max(1, data.vars.length - 1)),
    y: H - 100,
  }));

  const allNodes = [...threadNodes, ...varNodes];
  const nodeById = {};
  allNodes.forEach(n => nodeById[n.id] = n);

  const links = [];
  data.races.forEach(race => {
    race.threads.forEach(threadName => {
      const varId = `var_${race.varName}`;
      links.push({
        source: threadName,
        target: varId,
        severity: race.severity,
      });
    });
  });

  // Force sim
  if (d3Simulation) d3Simulation.stop();

  d3Simulation = d3.forceSimulation(allNodes)
    .force('link', d3.forceLink(links).id(d => d.id).distance(130).strength(0.3))
    .force('charge', d3.forceManyBody().strength(-220))
    .force('center', d3.forceCenter(W / 2, H / 2))
    .force('collision', d3.forceCollide().radius(40))
    .alphaDecay(0.03);

  // Links
  const linkSel = svg.append('g').selectAll('line')
    .data(links).join('line')
    .attr('class', d => `graph-link ${d.severity}`)
    .attr('marker-end', d => `url(#arrow-${d.severity})`);

  // Thread circles
  const threadG = svg.append('g').selectAll('g.thread-node')
    .data(threadNodes).join('g')
    .attr('class', 'thread-node')
    .call(d3.drag()
      .on('start', (e, d) => { if (!e.active) d3Simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag',  (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end',   (e, d) => { if (!e.active) d3Simulation.alphaTarget(0); d.fx = null; d.fy = null; })
    );

  const threadColors = ['#6366f1','#a855f7','#06b6d4','#10b981','#f59e0b','#ef4444'];
  threadG.append('circle')
    .attr('r', 20)
    .attr('fill', (d, i) => threadColors[i % threadColors.length])
    .attr('stroke', (d, i) => threadColors[i % threadColors.length])
    .attr('stroke-opacity', 0.4)
    .attr('filter', (d, i) => {
      const c = threadColors[i % threadColors.length];
      return `drop-shadow(0 0 10px ${c}80)`;
    })
    .style('opacity', 0)
    .transition().duration(600).delay((d, i) => i * 100)
    .style('opacity', 1);

  threadG.append('text').text(d => d.label.replace('Thread-','T'));

  // Var rectangles
  const varG = svg.append('g').selectAll('g.var-node')
    .data(varNodes).join('g')
    .attr('class', 'var-node');

  varG.append('rect')
    .attr('x', -36).attr('y', -16)
    .attr('width', 72).attr('height', 32)
    .attr('fill', d => {
      const inRace = data.races.some(r => `var_${r.varName}` === d.id && r.severity === 'danger');
      return inRace ? 'rgba(239,68,68,0.2)' : 'rgba(99,102,241,0.15)';
    })
    .attr('stroke', d => {
      const inRace = data.races.some(r => `var_${r.varName}` === d.id && r.severity === 'danger');
      return inRace ? '#ef4444' : '#6366f1';
    })
    .style('opacity', 0)
    .transition().duration(600).delay(400)
    .style('opacity', 1);

  varG.append('text').text(d => d.label);

  // Tooltip
  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip';
  container.appendChild(tooltip);

  threadG.on('mouseover', (e, d) => {
    const races = data.races.filter(r => r.threads.includes(d.label));
    tooltip.innerHTML = `<strong>${d.label}</strong><br/>${races.length ? races.map(r => `Racing on <code>${r.varName}</code>`).join('<br/>') : 'No races detected'}`;
    tooltip.classList.add('visible');
  }).on('mousemove', e => {
    const rect = container.getBoundingClientRect();
    tooltip.style.left = (e.clientX - rect.left + 12) + 'px';
    tooltip.style.top  = (e.clientY - rect.top  - 8) + 'px';
  }).on('mouseout', () => tooltip.classList.remove('visible'));

  varG.on('mouseover', (e, d) => {
    const varName = d.label;
    const races   = data.races.filter(r => r.varName === varName);
    tooltip.innerHTML = `<strong>${varName}</strong><br/>${races.length ? `${races.length} race condition(s) detected` : 'No races detected'}`;
    tooltip.classList.add('visible');
  }).on('mousemove', e => {
    const rect = container.getBoundingClientRect();
    tooltip.style.left = (e.clientX - rect.left + 12) + 'px';
    tooltip.style.top  = (e.clientY - rect.top  - 8) + 'px';
  }).on('mouseout', () => tooltip.classList.remove('visible'));

  // Simulation tick
  d3Simulation.on('tick', () => {
    linkSel
      .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x).attr('y2', d => d.target.y);
    threadG.attr('transform', d => `translate(${d.x},${d.y})`);
    varG.attr('transform',    d => `translate(${d.x},${d.y})`);
  });
}

function resetViz() {
  if (d3Simulation) {
    d3Simulation.alpha(1).restart();
  }
}

// ─── TIMELINE ────────────────────────────────────────
function renderTimeline(data) {
  const tracks = buildTimelineData(data);
  const tracksEl   = document.getElementById('timeline-tracks');
  const emptyEl    = document.getElementById('timeline-empty');
  const scrubberEl = document.getElementById('scrubber-container');

  emptyEl.style.display  = 'none';
  tracksEl.style.display = 'block';
  scrubberEl.style.display = 'flex';
  tracksEl.innerHTML = '';

  tracks.forEach(track => {
    const row = document.createElement('div');
    row.className = 'timeline-track';

    const label = document.createElement('div');
    label.className = 'track-label';
    label.textContent = track.name.replace('Thread-','T') + ':';

    const body = document.createElement('div');
    body.className = 'track-body';

    track.segments.forEach(seg => {
      const el = document.createElement('div');
      el.className = `track-segment ${seg.severity}`;
      el.style.left  = seg.start + '%';
      el.style.width = '0%';
      el.innerHTML = `<span class="seg-label">${seg.label}</span>`;
      body.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'width 0.8s cubic-bezier(0.34,1.56,0.64,1)';
        el.style.width = (seg.end - seg.start) + '%';
      }, 100 + Math.random() * 400);
    });

    row.appendChild(label);
    row.appendChild(body);
    tracksEl.appendChild(row);
  });

  timelineProgress = 0;
  document.getElementById('timeline-scrubber').value = 0;
  document.getElementById('scrubber-time').textContent = '0ms';
}

function timelineControl(action) {
  if (action === 'play') {
    if (timelinePlaying) {
      pauseTimeline();
    } else {
      playTimeline();
    }
  } else if (action === 'rewind') {
    timelineProgress = 0;
    document.getElementById('timeline-scrubber').value = 0;
    document.getElementById('scrubber-time').textContent = '0ms';
  } else if (action === 'forward') {
    timelineProgress = 100;
    document.getElementById('timeline-scrubber').value = 100;
    document.getElementById('scrubber-time').textContent = '100ms';
  }
}

function playTimeline() {
  if (!analysisData) return;
  timelinePlaying = true;
  document.getElementById('play-icon').style.display  = 'none';
  document.getElementById('pause-icon').style.display = 'block';

  timelineInterval = setInterval(() => {
    timelineProgress = Math.min(100, timelineProgress + 0.5 * timelineSpeed);
    document.getElementById('timeline-scrubber').value = timelineProgress;
    document.getElementById('scrubber-time').textContent = Math.round(timelineProgress) + 'ms';
    if (timelineProgress >= 100) pauseTimeline();
  }, 50);
}

function pauseTimeline() {
  timelinePlaying = false;
  clearInterval(timelineInterval);
  document.getElementById('play-icon').style.display  = 'block';
  document.getElementById('pause-icon').style.display = 'none';
}

function scrubTimeline(val) {
  timelineProgress = parseFloat(val);
  document.getElementById('scrubber-time').textContent = Math.round(timelineProgress) + 'ms';
}

function setSpeed(val) {
  timelineSpeed = parseFloat(val);
}

// ─── DETECTION PANEL ─────────────────────────────────
function renderDetectionPanel(data) {
  const listEl  = document.getElementById('detection-list');
  const emptyEl = document.getElementById('detection-empty');
  const badgeEl = document.getElementById('issue-count-badge');

  listEl.innerHTML = '';
  emptyEl.style.display = 'none';
  badgeEl.classList.remove('hidden');
  badgeEl.textContent = `${data.races.length} issue${data.races.length !== 1 ? 's' : ''}`;

  data.races.forEach((race, i) => {
    const card = document.createElement('div');
    card.className = `issue-card ${race.severity === 'danger' ? 'danger' : 'warning'}`;
    card.id = `issue-card-${i}`;
    card.onclick = () => selectIssue(i);

    card.innerHTML = `
      <div class="issue-header">
        <div class="issue-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          ${race.type}
        </div>
        <span class="issue-severity ${race.severity === 'danger' ? 'danger' : 'warn'}">${race.severity === 'danger' ? 'CRITICAL' : 'WARNING'}</span>
      </div>
      <div class="issue-details">
        <div class="issue-detail-row">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></ellipse></svg>
          Variable: <code>${race.varName}</code>
        </div>
        <div class="issue-detail-row">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
          Threads: ${race.threads.slice(0, 3).map(t => `<code>${t}</code>`).join(' ')}${race.threads.length > 3 ? ` +${race.threads.length - 3}` : ''}
        </div>
        <div class="issue-detail-row">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          Lines: <code>L${race.lines[0]}</code>${race.lines[1] !== race.lines[0] ? ` – <code>L${race.lines[1]}</code>` : ''}
        </div>
      </div>
    `;
    listEl.appendChild(card);
  });

  // Auto-select first issue
  if (data.races.length > 0) selectIssue(0);
}

function selectIssue(idx) {
  activeIssueIdx = idx;

  // Update card styles
  document.querySelectorAll('.issue-card').forEach((c, i) => {
    c.classList.toggle('active', i === idx);
  });

  // Highlight in Monaco
  if (monacoEditor && analysisData) {
    const race = analysisData.races[idx];
    const decorations = [{
      range: new monaco.Range(race.lines[0], 1, race.lines[1] || race.lines[0], 1000),
      options: {
        isWholeLine: true,
        className: 'race-line-highlight',
        glyphMarginClassName: 'race-glyph',
        overviewRuler: { color: '#ef4444', position: monaco.editor.OverviewRulerLane.Right },
      },
    }];
    monacoEditor.deltaDecorations([], decorations);
    monacoEditor.revealLineInCenter(race.lines[0]);
  }

  showSolution(idx, activeFix);
}

// ─── SOLUTIONS PANEL ─────────────────────────────────
function showSolution(issueIdx, fixType) {
  if (!analysisData) return;
  const race = analysisData.races[issueIdx];
  if (!race) return;

  const contentEl = document.getElementById('solutions-content');
  const emptyEl   = document.getElementById('solutions-empty');

  emptyEl.style.display  = 'none';
  contentEl.style.display = 'block';

  const fix = getFixSuggestion(race, fixType, analysisData.lang);

  contentEl.innerHTML = `
    <div class="solution-block">
      <div class="diff-container">
        <div class="diff-before">
          <div class="diff-header">
            <span>❌ Before — Unsafe Code (${race.varName})</span>
            <button class="copy-btn" onclick="copyText(\`${escHtml(fix.before)}\`)">Copy</button>
          </div>
          <pre class="diff-code">${escHtml(fix.before)}</pre>
        </div>
        <div class="diff-after">
          <div class="diff-header">
            <span>✅ After — Fixed with ${fixType}</span>
            <button class="copy-btn" onclick="copyText(\`${escHtml(fix.after)}\`)">Copy</button>
          </div>
          <pre class="diff-code">${escHtml(fix.after)}</pre>
        </div>
      </div>
    </div>
    <div class="solution-explanation">${fix.explanation}</div>
  `;
}

function initFixTabs() {
  document.querySelectorAll('.fix-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.fix-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      activeFix = tab.dataset.fix;
      if (activeIssueIdx !== null) showSolution(activeIssueIdx, activeFix);
    });
  });
}

// ─── HELPERS ─────────────────────────────────────────
function escHtml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

function copyText(text) {
  navigator.clipboard.writeText(text).then(() => {
    // Brief feedback
    const btns = document.querySelectorAll('.copy-btn');
    btns.forEach(b => { if (b.textContent === 'Copy') { b.textContent = 'Copied!'; setTimeout(() => b.textContent = 'Copy', 1500); } });
  });
}

function loadDemo() {
  scrollToAnalyzer();
  setTimeout(() => {
    if (monacoEditor) monacoEditor.setValue(CODE_SAMPLES[currentLang]);
    setTimeout(runAnalysis, 300);
  }, 500);
}

function scrollToAnalyzer() {
  document.getElementById('analyzer').scrollIntoView({ behavior: 'smooth' });
}

function resetAnalysisUI() {
  analysisData   = null;
  activeIssueIdx = null;

  document.getElementById('gauge-value').textContent = '--';
  document.getElementById('safety-grade').textContent = '—';
  document.getElementById('races-count').textContent  = '—';
  document.getElementById('thread-count').textContent = '—';
  document.getElementById('vars-count').textContent   = '—';
  document.getElementById('complexity-label').textContent = '—';
  document.getElementById('complexity-bar').style.width = '0%';
  document.getElementById('metrics-status').className = 'badge-neutral';
  document.getElementById('metrics-status').textContent = 'Awaiting Analysis';

  document.getElementById('thread-graph').style.display = 'none';
  document.getElementById('viz-empty').style.display = 'flex';

  document.getElementById('timeline-tracks').style.display = 'none';
  document.getElementById('timeline-empty').style.display = 'flex';
  document.getElementById('scrubber-container').style.display = 'none';

  document.getElementById('detection-list').innerHTML = '';
  document.getElementById('detection-empty').style.display = 'flex';
  document.getElementById('issue-count-badge').classList.add('hidden');

  document.getElementById('solutions-content').style.display = 'none';
  document.getElementById('solutions-empty').style.display = 'flex';

  pauseTimeline();
  timelineProgress = 0;
}

// ─── SCROLL ANIMATIONS ───────────────────────────────
function initScrollObserver() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.style.opacity = '1';
        e.target.style.transform = 'translateY(0)';
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.panel').forEach(panel => {
    panel.style.opacity = '0';
    panel.style.transform = 'translateY(32px)';
    panel.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
    io.observe(panel);
  });
}

// ─── NAVBAR SCROLL EFFECT ────────────────────────────
function initNavbar() {
  const nav = document.getElementById('navbar');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 60) {
      nav.style.background = 'rgba(5,8,17,0.92)';
      nav.style.boxShadow  = '0 1px 32px rgba(0,0,0,0.5)';
    } else {
      nav.style.background = 'rgba(5,8,17,0.7)';
      nav.style.boxShadow  = 'none';
    }
  });
}

// ─── PARALLAX ───────────────────────────────────────
function initParallax() {
  document.addEventListener('mousemove', e => {
    const x = (e.clientX / window.innerWidth  - 0.5) * 20;
    const y = (e.clientY / window.innerHeight - 0.5) * 20;
    const heroContent = document.querySelector('.hero-content');
    if (heroContent && window.scrollY < window.innerHeight) {
      heroContent.style.transform = `translate(${x * 0.3}px, ${y * 0.3}px)`;
    }
  });
}

// ─── INIT ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initParticleSystem();
  initHeroMiniCanvas();
  initCursor();
  initMagneticButtons();
  initMonaco();
  initLangSelector();
  initFixTabs();
  initScrollObserver();
  initNavbar();
  initParallax();
});
