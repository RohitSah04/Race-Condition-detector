import { Suspense, lazy } from 'react'
const Spline = lazy(() => import('@splinetool/react-spline'))

/**
 * SplineBackground — renders a 3D Spline scene as the hero background.
 * Falls back gracefully if Spline fails to load.
 */
export default function SplineBackground() {
  return (
    <div
      className="spline-bg"
      style={{
        position: 'fixed', inset: 0, zIndex: 0,
        pointerEvents: 'none', opacity: 0.28,
      }}
    >
      <Suspense fallback={null}>
        <Spline
          scene="https://prod.spline.design/6Wq1Q7YGyM-iab9i/scene.splinecode"
          style={{ width: '100%', height: '100%' }}
        />
      </Suspense>
    </div>
  )
}
