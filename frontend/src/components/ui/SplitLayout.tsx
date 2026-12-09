import type { ReactNode } from 'react'

/** Full-width main workspace with a sticky right panel on desktop (>=1024px) that stacks below on phones/tablets. */
export function StickyPanel({
  children,
  aside,
  wideAside = false,
}: {
  children: ReactNode
  aside: ReactNode
  wideAside?: boolean
}) {
  return (
    <div className={`split-layout ${wideAside ? 'split-layout--wide-aside' : ''}`}>
      <div className="stack cq-container">{children}</div>
      <aside className="sticky-panel stack">{aside}</aside>
    </div>
  )
}

/** Master-detail split view on desktop (>=1024px) with sticky detail pane on the right. */
export function MasterDetail({
  list,
  detail,
}: {
  list: ReactNode
  detail: ReactNode
}) {
  return (
    <div className="master-detail">
      <div className="stack-sm cq-container">{list}</div>
      <div className="sticky-panel stack">{detail}</div>
    </div>
  )
}
