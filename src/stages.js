const offer = (id, title, job, minimum, bonus, next) => ({ id, title, job, minimum, bonus, next });

export const stages = {
  university: { title: 'Университет', group: 0, fallback: 'city', offers: [
    offer('clients', 'Сдать серию заказов', 1, 6, 360, 'city'),
    offer('demo', 'Показать продукт на фестивале', 0, 8, 500, 'region'),
    offer('pilot', 'Подготовить демо для зарубежного партнёра', 0, 12, 700, 'europe'),
  ] },
  city: { title: 'Город', group: 1, fallback: 'country', demand: [0, 2], offers: [
    offer('clients', 'Закрепиться у городских клиентов', 1, 8, 700, 'country'),
    offer('demo', 'Представить продукт азиатскому партнёру', 0, 14, 950, 'asia'),
  ] },
  region: { title: 'Регион', group: 1, fallback: 'country', demand: [2, 0], offers: [
    offer('clients', 'Собрать региональную сеть клиентов', 1, 7, 700, 'country'),
    offer('demo', 'Показать локализованный продукт', 0, 14, 1000, 'europe'),
  ] },
  country: { title: 'Страна', group: 2, fallback: 'domestic', offers: [
    offer('clients', 'Завершить серию крупных заказов', 1, 8, 820, 'domestic'),
    offer('demo', 'Подготовить продукт для Европы', 0, 10, 1050, 'europe'),
    offer('pilot', 'Подготовить продукт для Азии', 0, 12, 1300, 'asia'),
  ] },
  domestic: { title: 'Внутренний рынок', group: 3, offers: [
    offer('clients', 'Закрепить контракты с клиентами', 1, 10, 1400),
    offer('demo', 'Выпустить большую версию продукта', 0, 10, 1500),
  ] },
  europe: { title: 'Европа', group: 3, entryFee: 1200, sites: ['poland'], offers: [
    offer('clients', 'Обслужить первую группу клиентов', 1, 8, 1350),
    offer('demo', 'Собрать поставку для филиала', 0, 10, 1600),
  ] },
  asia: { title: 'Азия', group: 3, entryFee: 1600, sites: ['singapore'], offers: [
    offer('clients', 'Обслужить первых партнёров', 1, 8, 1400),
    offer('demo', 'Подготовить продукт к приёмке', 0, 10, 1700),
  ] },
};

const legacy = ['university', 'city', 'country', 'domestic'];
export const stageIdOf = state => state.stageId ?? legacy[Math.floor(state.index / 3)];
export const stageOf = state => stages[stageIdOf(state)];
export const stageOfferOf = state => stageOf(state).offers.find(offer => offer.id === state.stageGoal);
export const stageUnits = (state, job) => (state.stageCounts ?? [0, 0])[job];
export const lastStagePeriod = state => state.index % 3 === 2;
export const requiredReviews = (state, offer = stageOfferOf(state)) => {
  if (!state.rules || !offer) return 0;
  return stages[offer.next]?.sites ? 2 : stageOf(state).sites && offer.job === 0 ? 1 : 0;
};
export const stageGoalReached = state => {
  const offer = stageOfferOf(state);
  return !!offer && stageUnits(state, offer.job) >= offer.minimum && (state.stageReviews ?? 0) >= requiredReviews(state, offer);
};

export function chooseStageGoal(state, choice, comparisons = null) {
  if (state.phase !== 'development' || state.stageGoal ||
    !stageOf(state).offers.some(offer => offer.id === choice)) return state;
  return { ...state, stageGoal: choice, stageComparison: comparisons };
}

export function advanceStage(state) {
  if (!lastStagePeriod(state)) return { ...state, index: state.index + 1 };
  const stage = stageOf(state);
  const offer = stageOfferOf(state);
  const reached = stageGoalReached(state);
  const destination = (reached && offer.next) || stage.fallback;
  const stageHistory = [...(state.stageHistory ?? []), {
    stage: stageIdOf(state), goal: offer?.title, reached, destination, cash: state.cash, comparisons: state.stageComparison ?? null,
    reviewCount: state.stageReviews ?? 0, reviewTarget: requiredReviews(state, offer),
  }];
  const next = { ...state, stageHistory };
  if (!destination) return next;
  return { ...next, stageId: destination, index: stages[destination].group * 3, stageGoal: null, stageCounts: [0, 0], stageReviews: 0, stageComparison: null };
}
