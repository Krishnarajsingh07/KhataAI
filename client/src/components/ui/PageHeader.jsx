/**
 * PageHeader — consistent page title + actions bar.
 *
 * Usage:
 *   <PageHeader title="Dashboard" subtitle="Your ledger, on autopilot">
 *     <Button>Add transaction</Button>
 *   </PageHeader>
 */
export default function PageHeader({ title, subtitle, children, className = '' }) {
  return (
    <div
      className={['flex flex-wrap items-center justify-between gap-3 p-5 border-b border-[#C7D2FE] bg-[#EEF2FF]', className].join(' ').trim()}
    >
      <div>
        <h3 className="text-[15px] font-semibold text-[#1E1B4B]">{title}</h3>
        {subtitle && <p className="text-[12px] text-[#55557A]">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
