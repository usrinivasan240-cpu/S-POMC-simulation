import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import { SimProvider } from './state/SimulationContext'
import MasterControl from './pages/MasterControl'
import Overview from './pages/Overview'
import Spacecraft from './pages/Spacecraft'
import Controls from './pages/Controls'
import Solar from './pages/Solar'
import Laser from './pages/Laser'
import ElectronSource from './pages/ElectronSource'
import Dla from './pages/Dla'
import Target from './pages/Target'
import PairProduction from './pages/PairProduction'
import Collection from './pages/Collection'
import Moderation from './pages/Moderation'
import Trap from './pages/Trap'
import Lab from './pages/Lab'
import Budget from './pages/Budget'
import Results from './pages/Results'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <SimProvider>
        <Layout>
          <Routes>
            <Route path="/master-control" element={<MasterControl />} />
            <Route path="/overview" element={<Overview />} />
            <Route path="/" element={<Navigate to="/master-control" replace />} />
            <Route path="/spacecraft" element={<Spacecraft />} />
            <Route path="/controls" element={<Controls />} />
            <Route path="/solar" element={<Solar />} />
            <Route path="/laser" element={<Laser />} />
            <Route path="/electron-source" element={<ElectronSource />} />
            <Route path="/dla" element={<Dla />} />
            <Route path="/target" element={<Target />} />
            <Route path="/pair-production" element={<PairProduction />} />
            <Route path="/collection" element={<Collection />} />
            <Route path="/moderation" element={<Moderation />} />
            <Route path="/trap" element={<Trap />} />
            <Route path="/lab" element={<Lab />} />
            <Route path="/budget" element={<Budget />} />
            <Route path="/results" element={<Results />} />
            <Route path="*" element={<Navigate to="/master-control" replace />} />
          </Routes>
        </Layout>
      </SimProvider>
    </BrowserRouter>
  )
}
