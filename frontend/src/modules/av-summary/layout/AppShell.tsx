import * as React from 'react'
import { Clapperboard } from 'lucide-react'
import { ModuleSidebar, ErrorScreen as BaseErrorScreen } from '@/components/module/ModuleShell'
import { CorpusWidget } from './CorpusWidget'
import { KeyHealthWidget } from './KeyHealthWidget'
import { VoiceBadge } from './VoiceBadge'

export {
  Workspace, SidebarGroup, PageHeader, PhaseStepper, LoadingScreen, FocusScreen,
} from '@/components/module/ModuleShell'

/** Side panel of the AV summary module: pipeline + progress up top, source corpus, key health and voice below. */
export function Sidebar({ children }: { children: React.ReactNode }) {
  return (
    <ModuleSidebar
      title="AV Summary Generator"
      subtitle="Narrated in the teacher's voice"
      icon={<Clapperboard className="size-[18px]" />}
      footer={<><VoiceBadge /><CorpusWidget /><KeyHealthWidget /></>}
    >
      {children}
    </ModuleSidebar>
  )
}

export function ErrorScreen({ message }: { message: string }) {
  return <BaseErrorScreen message={message} backTo="/av-summary" backLabel="Back to the AV summary generator" />
}
