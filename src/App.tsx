import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider, useApp } from './store'
import { ConfirmHost, Toasts } from './components/ui'
import { ErrorBoundary } from './components/ErrorBoundary'
import Layout from './components/Layout'
import Welcome from './pages/Welcome'
import ProfilePicker from './pages/ProfilePicker'
import Dashboard from './pages/Dashboard'
import Subjects from './pages/Subjects'
import SubjectPage from './pages/SubjectPage'
import Materials from './pages/Materials'
import MaterialEditor from './pages/MaterialEditor'
import MaterialView from './pages/MaterialView'
import Questions from './pages/Questions'
import QuestionEditorPage from './pages/QuestionEditorPage'
import Practice from './pages/Practice'
import Session from './pages/Session'
import Review from './pages/Review'
import Exam from './pages/Exam'
import ExamSetPage from './pages/ExamSetPage'
import Progress from './pages/Progress'
import ProfilePage from './pages/ProfilePage'
import SettingsPage from './pages/SettingsPage'

function Gate() {
  const { ready, profile, profiles, activeId } = useApp()
  if (!ready) return <div className="min-h-dvh bg-paper" />
  if (activeId && !profile) return <div className="min-h-dvh bg-paper" />
  if (!profile) {
    return (
      <Routes>
        <Route path="/nowy-profil" element={<Welcome />} />
        <Route path="*" element={profiles.length ? <ProfilePicker /> : <Welcome />} />
      </Routes>
    )
  }
  return (
    <Routes>
      <Route path="/profile" element={<ProfilePicker />} />
      <Route path="/nowy-profil" element={<Welcome />} />
      <Route path="/sesja" element={<Session />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="przedmioty" element={<Subjects />} />
        <Route path="przedmioty/:id" element={<SubjectPage />} />
        <Route path="materialy" element={<Materials />} />
        <Route path="materialy/nowy" element={<MaterialEditor />} />
        <Route path="materialy/:id" element={<MaterialView />} />
        <Route path="materialy/:id/edytuj" element={<MaterialEditor />} />
        <Route path="pytania" element={<Questions />} />
        <Route path="pytania/nowe" element={<QuestionEditorPage />} />
        <Route path="pytania/:id" element={<QuestionEditorPage />} />
        <Route path="cwicz" element={<Practice />} />
        <Route path="powtorki" element={<Review />} />
        <Route path="egzamin" element={<Exam />} />
        <Route path="egzamin/:id" element={<ExamSetPage />} />
        <Route path="postepy" element={<Progress />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="ustawienia" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <HashRouter>
          <Gate />
          <ConfirmHost />
          <Toasts />
        </HashRouter>
      </AppProvider>
    </ErrorBoundary>
  )
}
