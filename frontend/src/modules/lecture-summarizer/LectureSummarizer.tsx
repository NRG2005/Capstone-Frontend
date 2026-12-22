import { Route, Routes } from 'react-router-dom'
import SummarizerHome from './pages/SummarizerHome'
import LectureWorkspace from './pages/LectureWorkspace'
import CompressStudio from './pages/CompressStudio'

export default function LectureSummarizer() {
  return (
    <Routes>
      <Route index element={<CompressStudio />} />
      <Route path="advanced" element={<SummarizerHome />} />
      <Route path=":wid" element={<LectureWorkspace />} />
    </Routes>
  )
}
