import React, { useState, useCallback } from 'react'
import Navbar from './components/Navbar'
import HeroSection from './components/HeroSection'
import AnalyzerSection from './components/AnalyzerSection'
import Footer from './components/Footer'
import CustomCursor from './components/CustomCursor'
import ParticleCanvas from './components/ParticleCanvas'
import SplineBackground from './components/SplineBackground'

export default function App() {
  const [analysisData, setAnalysisData] = useState(null)
  const [currentLang, setCurrentLang] = useState('cpp')

  const scrollToAnalyzer = useCallback(() => {
    document.getElementById('analyzer')?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  return (
    <div className="min-h-screen bg-rg-bg text-white overflow-x-hidden">
      <CustomCursor />
      <ParticleCanvas />
      <SplineBackground />

      <Navbar onLaunch={scrollToAnalyzer} />
      <HeroSection onAnalyze={scrollToAnalyzer} onDemo={scrollToAnalyzer} />
      <AnalyzerSection
        analysisData={analysisData}
        setAnalysisData={setAnalysisData}
        currentLang={currentLang}
        setCurrentLang={setCurrentLang}
      />
      <Footer />
    </div>
  )
}
