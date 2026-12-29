/**
 * Table — shared data table with the indigo design system.
 *
 * Left-aligned headers, indigo header background, zebra-free clean rows,
 * hover state, and responsive horizontal scroll.
 *
 * Usage:
 *   <Table>
 *     <Table.Header>
 *       <Table.Row>
 *         <Table.Cell>Customer</Table.Cell>
 *         <Table.Cell className="text-right">Amount</Table.Cell>
 *       </Table.Row>
 *     </Table.Header>
 *     <Table.Body>
 *       {rows.map(row => (
 *         <Table.Row key={row.id} onClick={() => select(row)}>
 *           <Table.Cell>{row.name}</Table.Cell>
 *           <Table.Cell className="text-right">{row.amount}</Table.Cell>
 *         </Table.Row>
 *       ))}
 *     </Table.Body>
 *   </Table>
 */
export default function Table({ children, className = '', ...rest }) {
  return (
    <div className={['overflow-x-auto no-overflow-x', className].join(' ').trim()} {...rest}>
      <table className="w-full border-collapse">{children}</table>
    </div>
  );
}

Table.Header = function TableHeader({ children, className = '', ...rest }) {
  return (
    <thead className={['bg-[--primary-soft]', className].join(' ').trim()} {...rest}>
      {children}
    </thead>
  );
};

Table.Row = function TableRow({ children, className = '', ...rest }) {
  return (
    <tr className={['border-b border-[#E8ECFE] last:border-0 hover:bg-[--primary-soft] transition', className].join(' ').trim()} {...rest}>
      {children}
    </tr>
  );
};

Table.Cell = function TableCell({ children, className = '', align = 'left', ...rest }) {
  const alignClass = align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <td className={['px-4 py-3 text-[14px] text-[var(--text)]', alignClass, className].join(' ').trim()} {...rest}>
      {children}
    </td>
  );
};

Table.Cell.Header = function TableHeaderCell({ children, className = '', ...rest }) {
  return (
    <th
      className={[
        'px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] bg-[--primary-soft] text-left border-b border-[#C7D2FE]',
        className,
      ].join(' ').trim()}
      {...rest}
    >
      {children}
    </th>
  );
};
