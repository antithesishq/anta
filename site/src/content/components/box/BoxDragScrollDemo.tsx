import { Box, Button, Input, Select, Tag } from '@antadesign/anta'

export default function BoxDragScrollDemo() {
  return (
    <form style={{ width: 'min(460px, 100%)' }}>
      <Box dragScroll edgeScroll fade display="flex" gap={12} padding={12} round={8} tabIndex={0}
        role="region" aria-label="Project filters"
        style={{ alignItems: 'end', border: '1px solid var(--border-4)' }}>
        <Button type="reset" label="Reset" style={{ flex: 'none' }} />
        <Input aria-label="Search" placeholder="Search" name="search" style={{ flex: '0 0 132px' }} />
        <Select aria-label="Status" name="status" options={['All', 'Open', 'Closed']}
          defaultValue="All" style={{ flex: '0 0 132px' }} />
        {['Frontend', 'Design systems', 'Accessibility', 'Performance'].map(label => (
          <Tag key={label} size="small" label={label} style={{ flex: 'none' }} />
        ))}
      </Box>
    </form>
  )
}
