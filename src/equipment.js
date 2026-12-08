export const equipment = [
  { id: 'tools', name: 'Набор инструментов', price: 950, hours: [3, 0], delay: 0, permanent: true,
    detail: 'Включается сразу. Добавляет три часа первой специальности в каждой смене.' },
  { id: 'bench', name: 'Стенд приёмки', price: 850, hours: [0, 4], delay: 1, permanent: true,
    detail: 'Нужна смена на установку. Со следующего хода даёт четыре часа второй специальности.' },
  { id: 'helper', name: 'Помощник на смену', price: 440, hours: [0, 3], delay: 0, permanent: false,
    detail: 'Добавляет три часа второй специальности сегодня. Можно пригласить ещё раз в следующую смену.' },
];

export function equipmentHours(state) {
  const permanent = state.equipment && equipment.find(item => item.id === state.equipment.id);
  return [0, 1].map(index =>
    (permanent && state.equipment.ready <= state.index ? permanent.hours[index] : 0) +
    (state.helper === state.index ? equipment[2].hours[index] : 0));
}
