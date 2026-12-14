export const guideSteps = [
  { selector: '#laptop-pin', title: 'Первый заказ', text: 'Открой заказы на ноутбуке и выбери игру для ярмарки.', action: 'order' },
  { view: 'brief', selector: '[data-guide-term="required"]', title: 'Блоки', text: 'Столько блоков ты обещаешь заказчику. От их количества меняются оплата и объём работы.' },
  { view: 'brief', selector: '[data-guide-term="deadline"]', title: 'Смены и срок', text: 'Выбери, сколько смен закладываешь на ярмарку. После обучения обычные заказы дают от 3 до 5 смен, срочные от 1 до 2. Если всё готово раньше, выбери план с приёмкой.' },
  { view: 'brief', selector: '[data-guide-term="hours"]', title: 'Длительность смены', text: 'У каждого сотрудника свой лимит часов, даже если смена длится дольше.' },
  { view: 'brief', selector: '.studio-terms-money', title: 'Расход и оплата', text: 'Зарплату платим каждую смену. Заказчик заплатит после приёмки.' },
  { view: 'brief', selector: '.studio-project-hours', title: 'Часы команды', text: 'Сравни, сколько часов нужно и сколько есть. Чтобы изменить состав, открой «К команде».', action: 'team' },
  { view: 'team', selector: '[data-candidate="dev"]', title: 'Специализация', text: 'Программист собирает блоки, тестировщик проверяет их. Универсал делит свои часы между обеими задачами.' },
  { view: 'team', selector: '[data-candidate="qa"] .candidate-hours', title: 'Часы тестировщика', text: 'У стартового тестировщика до двух часов за смену. Более длинная смена не увеличит его лимит.' },
  { view: 'shift', selector: '.studio-shift-cards', title: 'План работы', text: 'Сравни варианты. В каждом видно, сколько блоков команда соберёт и протестирует.', action: 'shift' },
  { view: 'shift', selector: '.studio-shift-cards', title: 'Общая приёмка', text: 'Для оплаты нужно протестировать все обещанные блоки и пройти приёмку. Выбери доступный план сдачи.', action: 'accept' },
];

const officeTour = [
  { selector: '#shop-pin', title: 'Улучшения офиса', text: 'Здесь можно купить стенд для тестирования или переехать в помещение с большим числом рабочих мест.' },
  { selector: '#monitor-pin', title: 'Игра', text: 'Здесь можно запустить готовый фрагмент игры и попробовать доставить посылку.' },
  { selector: '#board-pin', title: 'Анализ проблем', text: 'На доске видно, сколько блоков ждёт тестов и что мешает работе. Здесь же можно принять срочную правку до запуска смены.' },
  { selector: '#archive-pin', title: 'Отчёты', text: 'Здесь история заказов, смен и кассы. После двух закрытых заказов здесь можно заказать графики и дерево решений для выбранного ТЗ.' },
  { selector: '#team-pin', title: 'Команда', text: 'Здесь нанимают сотрудников и назначают их на проект.' },
  { selector: '#desk0-pin', title: 'Рабочие места', text: 'Нажми на стол, чтобы посмотреть, кто здесь сидит, или поменять сотрудников местами.' },
  { selector: '#laptop-pin', title: 'Заказы', text: 'У ноутбука можно ознакомиться с любым заказом, принять его или отказаться. Здесь же появляются случайные события.' },
  { selector: '[data-studio="settings"]', title: 'Настройки', text: 'Здесь можно изменить анимацию, громкость и масштаб. Смена длится десять секунд в любом режиме.' },
  { selector: '[data-studio="restart"]', title: 'Начать заново', text: 'Эта кнопка возвращает в главное меню, где можно начать новую игру.' },
  { selector: '#rearrange-pin', title: 'Перестановка', text: 'Открой вид сверху, перетащи мебель и сохрани расстановку для этого помещения.' },
];

export function guideStep(studio, step) {
  const guide = studio.guide;
  const next = Math.max(0, Math.min(guideSteps.length, step));
  if (guide.step === next) return studio;
  const view = guideSteps[next]?.view;
  const byView = view ? { ...guide.byView, [view]: next } : guide.byView;
  return { ...studio, guide: { ...guide, byView, step: next, reached: Math.max(guide.reached, next) } };
}

export function tutorialAction(studio, action) {
  if (studio.contracts.some(contract => contract.id === 'fair')) return studio;
  if (action === 'order' && studio.guide.reached < 1) return guideStep(studio, 1);
  if (action === 'team' && studio.guide.reached < 6 && studio.guide.reached >= 1) return guideStep(studio, 6);
  if (action === 'signed') return guideStep(studio, 8);
  if (action === 'last-shift') return guideStep(studio, 9);
  return studio;
}

export function tutorialHint(studio, view, { fairDraft, hiringCandidate, buildAvailable } = {}) {
  const { step, byView, reached } = studio.guide;
  const coaching = (selector, title, text) => ({ selector, title, text });
  const report = studio.reports.at(-1);
  if (!view && studio.pending?.report.id === 'fair') return coaching('#control', 'Смена идёт',
    'Здесь обновляется выпуск за десять секунд смены. У ноутбука есть «Заказы», а через смену там появляется случайное событие.');
  if (!view && studio.reportDue && report?.id === 'fair') return coaching('#control [data-studio="shift-result"]',
    'Смена завершена', 'Открой итоги и посмотри, сколько блоков готово и сколько денег ушло на смену.');
  if (view === 'report' && report?.id === 'fair') return report.result
    ? coaching('.studio-facts', 'Расчёт по первому заказу',
      'Сверь выпуск и оплату. После двух закрытых заказов можно нанять аналитика, чтобы открыть графики смен и дерево решений.' +
        (studio.active ? '' : ' Затем нажми «Обзор офиса».'))
    : coaching('.studio-facts', 'Что получилось за смену',
      'Сравни разработанные и протестированные блоки. Блоки, которые ещё ждут тестов, можно проверить в следующую смену. Открой её план.');
  if (!view && !studio.active && !studio.reportDue && studio.contracts.length === 1 && studio.contracts[0].id === 'fair') {
    const index = studio.guide.officeTour ?? 0;
    const stop = officeTour[index];
    if (stop) {
      const step = stop.selector === '#monitor-pin' && !buildAvailable ? coaching('#desk0-pin', stop.title,
        'Игра откроется, когда команда закончит первый блок.') : stop;
      return { ...step, index, officeTour: true, finish: index === officeTour.length - 1 };
    }
  }
  if (!guideSteps[step] || studio.contracts.some(contract => contract.id === 'fair')) return null;
  const at = (index, selector) => ({ ...guideSteps[index], index, selector: selector ?? guideSteps[index].selector });
  if (step === 0 && !view) return at(0);
  if (step === 0 && view === 'orders') return at(0, '[data-studio="select-project"][data-value="fair"]');
  if (view === 'brief' && fairDraft && reached >= 1) {
    if (reached >= 6 && studio.staff.length >= 2) return coaching('[data-studio="sign"]', 'Утверди ТЗ',
      'Сравни нужные и доступные часы. Когда срок, объём и расходы тебя устраивают, утверди ТЗ и выбери план первой смены.');
    return at(byView?.brief ?? (guideSteps[step].view === 'brief' ? step : 1));
  }
  if (view === 'team' && fairDraft && !studio.active) {
    if (studio.staff.length >= 2) return coaching('[data-studio="brief"]', 'Команда готова',
      'Нажми «К ТЗ», чтобы сравнить часы команды с требованиями заказа, затем утверди ТЗ.');
    if (!studio.staff.includes('dev')) return coaching('[data-value="hire/dev"]', 'Найми программиста',
      'Для первого заказа подойдёт пара из программиста и тестировщика. Нажми «Нанять» у программиста, чтобы он собирал блоки.');
    return coaching('[data-value="hire/qa"]', 'Найми тестировщика',
      'Нажми «Нанять» у тестировщика. Он тестирует блоки и проводит приёмку. У него до двух часов за смену.');
  }
  if (view === 'team' && reached >= 6) return at(byView?.team ?? (step === 7 ? 7 : 6));
  if (view === 'staff' && fairDraft && hiringCandidate) return coaching('[data-studio="staff-commit"]', 'Подтверди наём',
    hiringCandidate === 'qa'
      ? 'У стартового тестировщика до двух часов за смену. Сверь зарплату и нажми «Подтвердить», чтобы нанять его.'
      : 'Сверь часы и зарплату за смену. Нажми «Подтвердить», чтобы нанять сотрудника.');
  if (view === 'shift' && studio.active?.brief.id === 'fair') return at(studio.active.progress.left === 1 ? 9 : 8);
  return null;
}
