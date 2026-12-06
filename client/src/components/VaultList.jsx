import AnimatedList from './AnimatedList';

export default function VaultList({
  items,
  maxHeight = '60vh',
  onItemSelect,
  renderItem,
  className = '',
}) {
  return (
    <AnimatedList
      items={items}
      maxHeight={maxHeight}
      onItemSelect={onItemSelect}
      renderItem={renderItem}
      theme="dark"
      accentColor="#00E5A0"
      frame={false}
      radius={12}
      gap={10}
      width="100%"
      animation="pop"
      animateOnce
      stagger={0.04}
      showGradients={items.length > 5}
      displayScrollbar
      selectOnHover
      className={className}
    />
  );
}
