// ── Code Samples ─────────────────────────────────────
export const CODE_SAMPLES = {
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
    for (int i = 0; i < 4; i++)
        threads.push_back(thread(increment, 1000));
    thread t5(transfer, 200);
    thread t6(transfer, 300);
    for (auto& t : threads) t.join();
    t5.join(); t6.join();
    cout << "Counter: " << counter << endl;
    cout << "Balance: " << balance << endl;
    return 0;
}`,

  java: `import java.util.concurrent.*;

public class BankAccount {
    private int balance = 5000;
    private int transactionLog = 0;

    // UNSAFE: No synchronization
    public void deposit(int amount) {
        int current = balance;
        Thread.yield();
        balance = current + amount;  // RACE CONDITION
        transactionLog++;            // RACE CONDITION
    }

    public void withdraw(int amount) {
        if (balance >= amount) {
            balance -= amount;       // RACE CONDITION: TOCTOU
            transactionLog++;        // RACE CONDITION
        }
    }

    public static void main(String[] args) throws InterruptedException {
        BankAccount account = new BankAccount();
        ExecutorService pool = Executors.newFixedThreadPool(5);
        for (int i = 0; i < 3; i++) {
            pool.submit(() -> account.deposit(100));
            pool.submit(() -> account.withdraw(50));
        }
        pool.shutdown();
        pool.awaitTermination(5, TimeUnit.SECONDS);
    }
}`,

  python: `import threading
import time

shared_counter = 0
shared_list = []
file_writing = False

def increment_counter(thread_id, iterations):
    global shared_counter
    for _ in range(iterations):
        temp = shared_counter      # Read
        time.sleep(0.0001)
        shared_counter = temp + 1  # Write — RACE CONDITION

def append_to_list(thread_id, value):
    global shared_list, file_writing
    if not file_writing:           # TOCTOU: Check
        file_writing = True
        shared_list.append(value)  # RACE CONDITION
        file_writing = False

def writer_thread(tid):
    for i in range(50):
        increment_counter(tid, 1)
        append_to_list(tid, f"T{tid}-{i}")

threads = []
for i in range(4):
    t = threading.Thread(target=writer_thread, args=(i,))
    threads.append(t)
    t.start()
for t in threads:
    t.join()
print(f"Counter: {shared_counter}")`,

  c: `#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>
#include <unistd.h>

int shared_counter = 0;
int global_sum = 0;

void* count_up(void* arg) {
    for (int i = 0; i < 10000; i++) {
        shared_counter++;    /* RACE CONDITION: Not atomic! */
    }
    return NULL;
}

void* add_values(void* arg) {
    for (int i = 1; i <= 100; i++) {
        int temp = global_sum;
        usleep(1);
        global_sum = temp + i;  /* RACE CONDITION */
    }
    return NULL;
}

int main() {
    pthread_t threads[6];
    int ids[6];
    for (int i = 0; i < 4; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, count_up, &ids[i]);
    }
    for (int i = 4; i < 6; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, add_values, &ids[i]);
    }
    for (int i = 0; i < 6; i++)
        pthread_join(threads[i], NULL);
    return 0;
}`,
};

// ── Race Patterns ─────────────────────────────────────
export const RACE_PATTERNS = {
  cpp: [
    { varName: 'counter',  threads: ['Thread-1','Thread-2','Thread-3','Thread-4'], lines: [7,11],  type: 'Read-Write Conflict',   severity: 'danger' },
    { varName: 'balance',  threads: ['Thread-5','Thread-6'],                       lines: [17,18], type: 'Lost Update (TOCTOU)',   severity: 'danger' },
  ],
  java: [
    { varName: 'balance',        threads: ['Pool-1','Pool-2','Pool-3'], lines: [10,17], type: 'Check-Then-Act (TOCTOU)', severity: 'danger' },
    { varName: 'transactionLog', threads: ['Pool-1','Pool-4','Pool-5'], lines: [12,19], type: 'Atomicity Violation',      severity: 'danger' },
  ],
  python: [
    { varName: 'shared_counter', threads: ['Thread-0','Thread-1','Thread-2','Thread-3'], lines: [11,13], type: 'Read-Modify-Write',       severity: 'danger' },
    { varName: 'file_writing',   threads: ['Thread-0','Thread-2'],                       lines: [19,22], type: 'Check-Then-Act (TOCTOU)', severity: 'warning' },
    { varName: 'shared_list',    threads: ['Thread-1','Thread-3'],                       lines: [21,21], type: 'Atomicity Violation',      severity: 'warning' },
  ],
  c: [
    { varName: 'shared_counter', threads: ['Thread-0','Thread-1','Thread-2','Thread-3'], lines: [9,9],   type: 'Non-Atomic Increment', severity: 'danger' },
    { varName: 'global_sum',     threads: ['Thread-4','Thread-5'],                       lines: [17,19], type: 'Lost Update',           severity: 'danger' },
  ],
};

// ── Analyzer ──────────────────────────────────────────
export function analyzeCode(code, lang) {
  const patterns = RACE_PATTERNS[lang] || RACE_PATTERNS.cpp;
  const lines    = code.split('\n').length;
  const dangerCount  = patterns.filter(p => p.severity === 'danger').length;
  const warningCount = patterns.filter(p => p.severity === 'warning').length;
  const riskScore    = Math.min(100, dangerCount * 35 + warningCount * 15 + 5);
  const safetyGrades = ['A','B','C','D','F'];
  const gradeIdx     = Math.min(4, Math.floor(riskScore / 20));
  const safetyGrade  = safetyGrades[gradeIdx];
  const uniqueVars    = [...new Set(patterns.map(p => p.varName))];
  const uniqueThreads = [...new Set(patterns.flatMap(p => p.threads))];
  const complexity    = Math.min(100, lines * 1.5);
  let complexityLabel = 'Low';
  if (complexity > 60) complexityLabel = 'High';
  else if (complexity > 30) complexityLabel = 'Medium';
  return {
    races: patterns, riskScore, safetyGrade,
    threadCount: uniqueThreads.length, varCount: uniqueVars.length,
    lineCount: lines, complexity, complexityLabel,
    threads: uniqueThreads, vars: uniqueVars, lang,
  };
}

// ── Fix Suggestions ───────────────────────────────────
export function getFixSuggestion(race, fixType, lang) {
  const suggestions = {
    cpp: {
      mutex: {
        before: `// ❌ UNSAFE — No synchronization\n${race.varName}++;`,
        after: `// ✅ FIXED with std::mutex\n#include <mutex>\nstd::mutex mtx;\n\n{\n    std::lock_guard<std::mutex> lock(mtx);\n    ${race.varName}++;\n}   // Mutex auto-released`,
        explanation: `A <strong>std::mutex</strong> ensures only one thread can access <code>${race.varName}</code> at a time. <strong>lock_guard</strong> auto-releases the lock when it goes out of scope, preventing deadlocks.`,
      },
      semaphore: {
        before: `// ❌ UNSAFE — Concurrent access\n${race.varName}++;`,
        after: `// ✅ FIXED with counting semaphore (C++20)\n#include <semaphore>\nstd::binary_semaphore sem(1);\n\nsem.acquire();\n${race.varName}++;\nsem.release();`,
        explanation: `A <strong>binary semaphore</strong> acts as a mutex with acquire/release semantics. Unlike a mutex, semaphores can be signaled from a different thread.`,
      },
      atomic: {
        before: `// ❌ UNSAFE — Non-atomic increment\nint ${race.varName} = 0;\n${race.varName}++;`,
        after: `// ✅ FIXED with std::atomic\n#include <atomic>\nstd::atomic<int> ${race.varName}(0);\n\n${race.varName}.fetch_add(1, std::memory_order_seq_cst);`,
        explanation: `<strong>std::atomic</strong> is the fastest solution for simple integer operations. It guarantees that <code>fetch_add</code> is executed as a single indivisible instruction — no lock overhead.`,
      },
    },
    java: {
      mutex: {
        before: `// ❌ UNSAFE — No synchronization\n${race.varName} += amount;`,
        after: `// ✅ FIXED with synchronized keyword\nprivate final Object lock = new Object();\n\nsynchronized(lock) {\n    ${race.varName} += amount;\n}`,
        explanation: `Java's <strong>synchronized</strong> keyword provides mutual exclusion using the object's intrinsic monitor lock.`,
      },
      semaphore: {
        before: `// ❌ UNSAFE — Race on ${race.varName}\n${race.varName}++;`,
        after: `// ✅ FIXED with Semaphore\nimport java.util.concurrent.Semaphore;\nSemaphore sem = new Semaphore(1);\n\ntry {\n    sem.acquire();\n    ${race.varName}++;\n} finally {\n    sem.release();\n}`,
        explanation: `<strong>java.util.concurrent.Semaphore</strong> controls access to shared resources. Always use try-finally to guarantee release.`,
      },
      atomic: {
        before: `// ❌ UNSAFE — Non-atomic\nprivate int ${race.varName} = 0;\n${race.varName}++;`,
        after: `// ✅ FIXED with AtomicInteger\nimport java.util.concurrent.atomic.AtomicInteger;\nprivate AtomicInteger ${race.varName} = new AtomicInteger(0);\n\n${race.varName}.incrementAndGet();`,
        explanation: `<strong>AtomicInteger</strong> uses low-level CPU atomic instructions (CAS) to perform lock-free thread-safe operations.`,
      },
    },
    python: {
      mutex: {
        before: `# ❌ UNSAFE — No lock\n${race.varName} += 1`,
        after: `# ✅ FIXED with threading.Lock\nimport threading\nlock = threading.Lock()\n\nwith lock:\n    ${race.varName} += 1`,
        explanation: `Python's <strong>threading.Lock</strong> provides mutual exclusion. The <code>with</code> statement ensures the lock is always released.`,
      },
      semaphore: {
        before: `# ❌ UNSAFE — Concurrent writes\n${race.varName} = True`,
        after: `# ✅ FIXED with threading.Semaphore\nimport threading\nsem = threading.Semaphore(1)\n\nwith sem:\n    ${race.varName} = True`,
        explanation: `<strong>threading.Semaphore</strong> allows N threads simultaneously (here N=1). Semaphores are ideal for rate-limiting.`,
      },
      atomic: {
        before: `# ❌ UNSAFE — Non-atomic\n${race.varName} = ${race.varName} + 1`,
        after: `# ✅ FIXED with multiprocessing.Value\nfrom multiprocessing import Value\n${race.varName} = Value('i', 0)\nwith ${race.varName}.get_lock():\n    ${race.varName}.value += 1`,
        explanation: `<strong>multiprocessing.Value</strong> with its built-in lock provides atomic access. For counters, consider using <code>Queue</code> or <code>collections.deque</code>.`,
      },
    },
    c: {
      mutex: {
        before: `/* ❌ UNSAFE */\n${race.varName}++;`,
        after: `/* ✅ FIXED with pthread_mutex */\n#include <pthread.h>\npthread_mutex_t mtx = PTHREAD_MUTEX_INITIALIZER;\n\npthread_mutex_lock(&mtx);\n${race.varName}++;\npthread_mutex_unlock(&mtx);`,
        explanation: `POSIX <strong>pthread_mutex</strong> is the standard synchronization primitive in C. Always pair lock/unlock.`,
      },
      semaphore: {
        before: `/* ❌ UNSAFE */\n${race.varName}++;`,
        after: `/* ✅ FIXED with POSIX semaphore */\n#include <semaphore.h>\nsem_t sem;\nsem_init(&sem, 0, 1);\n\nsem_wait(&sem);\n${race.varName}++;\nsem_post(&sem);\nsem_destroy(&sem);`,
        explanation: `POSIX <strong>sem_t</strong> provides counting semaphores. Always call <code>sem_destroy()</code> when done.`,
      },
      atomic: {
        before: `/* ❌ UNSAFE */\n${race.varName}++;`,
        after: `/* ✅ FIXED with C11 stdatomic */\n#include <stdatomic.h>\natomic_int ${race.varName} = ATOMIC_VAR_INIT(0);\n\natomic_fetch_add(&${race.varName}, 1);`,
        explanation: `C11 introduces <strong>_Atomic</strong> types. <code>atomic_fetch_add</code> maps to a single CPU instruction (LOCK XADD on x86).`,
      },
    },
  };
  return suggestions[lang]?.[fixType] || suggestions.cpp[fixType];
}
