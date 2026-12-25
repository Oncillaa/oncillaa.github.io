import { validate } from './model.js';
export function example(language = 'en') {
  const ru = language === 'ru';
  const names = ru ? ['Запрос получен', 'Собрать черновик', 'Всё готово?', 'Опубликовать', 'Закрыть задачу', 'Внести правки'] : ['Request arrives', 'Draft the brief', 'Ready to ship?', 'Publish update', 'Close request', 'Revise the draft'];
  const notes = ru ? ['Зафиксируй цель и ограничения.', 'Собери контекст, ссылки и макеты.', 'Проверь, понятны ли цель и следующий шаг.', 'Выпусти согласованную версию.', 'Сохрани ссылку и итог.', 'Уточни замечания и вернись к проверке.'] : ['Capture the goal and constraints.', 'Gather context, references and mockups.', 'Check whether the goal and next action are clear.', 'Publish the agreed version.', 'Save the link and outcome.', 'Resolve feedback and return to the check.'];
  const data = [['start', 96, 110], ['action', 372, 110], ['decision', 648, 110], ['action', 924, 110], ['end', 924, 310], ['action', 648, 310]];
  return validate({
    format: 'workflow-sketch.v1',
    title: ru ? 'Редакционный цикл' : 'Editorial handoff',
    nodes: data.map(([kind, x, y], i) => ({
      id: 'n' + (i + 1),
      kind,
      x,
      y,
      label: names[i],
      note: notes[i]
    })),
    edges: [['n1', 'n2', ''], ['n2', 'n3', ''], ['n3', 'n4', ru ? 'Да' : 'Yes'], ['n4', 'n5', ''], ['n3', 'n6', ru ? 'Нет' : 'No'], ['n6', 'n2', ru ? 'Повтор' : 'Retry']].map(([from, to, label], i) => ({
      id: 'e' + (i + 1),
      from,
      to,
      label
    }))
  });
}
