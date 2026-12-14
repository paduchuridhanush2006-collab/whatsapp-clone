/**
 * AppShell — responsive two-pane messaging layout.
 * `showChat` (mobile): false → conversation list pane, true → thread pane.
 * Desktop shows both panes side by side regardless.
 */
export default function AppShell({ showChat = false, children }) {
  return (
    <div className="flex h-dvh overflow-hidden bg-canvas text-ink">
      <div
        className={`h-full min-h-0 w-full md:flex md:w-auto ${showChat ? 'hidden md:flex' : 'flex'}`}
      >
        {/* list pane */}
        {children?.[0]}
      </div>
      <div
        className={`h-full min-h-0 flex-1 md:flex ${showChat ? 'flex' : 'hidden md:flex'}`}
      >
        {/* thread pane */}
        {children?.[1]}
      </div>
      {/* modals and overlays */}
      {Array.isArray(children) ? children.slice(2) : null}
    </div>
  );
}
