import { NavLink, Route, Routes } from 'react-router-dom'
import { ClipboardList, Lightbulb, Library as LibraryIcon, PenLine } from 'lucide-react'
import { ModuleSidebar, SidebarGroup, Workspace } from '@/components/module/ModuleShell'
import { cn } from '@/lib/utils'
import Generate from './pages/Generate'
import Ideas from './pages/Ideas'
import Library from './pages/Library'
import './ag.css'

const NAV = [
  { to: '/assignment-generator', label: 'Generate Assignment', icon: PenLine, end: true },
  { to: '/assignment-generator/ideas', label: 'Assignment Ideas', icon: Lightbulb, end: false },
  { to: '/assignment-generator/library', label: 'Library', icon: LibraryIcon, end: false },
]

const TIERS = [
  ['🍌', 'Banana', '~2 marks · 1–2 hours'],
  ['🍊', 'Orange', 'Test-like · 5–6 hours'],
  ['🥭', 'Jackfruit', 'Multi-week project'],
]

export default function AssignmentGenerator() {
  return (
    <Workspace
      wide
      sidebar={
        <ModuleSidebar
          title="Assignment Generator"
          subtitle="Faculty tools"
          icon={<ClipboardList className="size-[18px]" />}
          footer={
            <div className="px-1">
              <p className="eyebrow mb-2">Difficulty tiers</p>
              <ul className="flex flex-col gap-1">
                {TIERS.map(([emoji, name, desc]) => (
                  <li key={name} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>{emoji}</span><span className="font-medium text-foreground">{name}</span><span className="truncate">{desc}</span>
                  </li>
                ))}
              </ul>
            </div>
          }
        >
          <SidebarGroup title="Workspace">
            <nav className="flex flex-col gap-1">
              {NAV.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to} to={to} end={end}
                  className={({ isActive }) => cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] transition-colors',
                    isActive ? 'bg-primary font-medium text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <Icon className="size-4" />{label}
                </NavLink>
              ))}
            </nav>
          </SidebarGroup>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Every assignment is generated bias-checked and LLM-resistant, with a sample solution,
            version history and MD / PDF / DOCX / Jupyter exports.
          </p>
        </ModuleSidebar>
      }
    >
      <div className="ag-root">
        <Routes>
          <Route index element={<Generate />} />
          <Route path="ideas" element={<Ideas />} />
          <Route path="library" element={<Library />} />
        </Routes>
      </div>
    </Workspace>
  )
}
