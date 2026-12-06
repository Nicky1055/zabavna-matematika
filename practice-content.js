(() => {
  const multiDigitMax = 999999999999;
  const ranges = [20, 100, 1000, multiDigitMax];
  const multiDigitBands = [1000, 100000, 10000000, 1000000000, 10000000000, 100000000000];
  const pick = (min, max, random) => min + Math.floor(random() * (max - min + 1));
  const format = new Intl.NumberFormat('bg-BG', { useGrouping: 'always' });

  function levelLabel(level) {
    const [range, operation, regroup] = level.split(':');
    if (range === 'grade') return `${operation}. клас`;
    const action = { add: 'събиране', subtract: 'изваждане', mixed: 'събиране и изваждане' }[operation];
    const difficulty = { with: 'с преминаване или заемане', without: 'без преминаване или заемане', mixed: 'смесени задачи' }[regroup];
    return `До ${format.format(Number(range))} · ${action} · ${difficulty}`;
  }

  function shuffleItems(items, random) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
      const other = pick(0, index, random);
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function arithmeticTask(lower, upper, operation, regroup, random) {
    const subtract = operation === 'subtract';
    const left = pick(lower, subtract ? upper : upper - 1, random);
    const digits = String(left).split('').reverse().map(Number);
    // In a large band, its upper limit is all nines. Choose each digit of the
    // second operand directly for the no-carry/no-borrow case.
    const right = lower >= 1000 && regroup === 'without'
      ? digits.reduce((value, digit, index) => value + pick(0, subtract ? digit : 9 - digit, random) * 10 ** index, 0)
      : pick(1, subtract ? left : upper - left, random);
    if (right === 0) return null;
    const needsRegroup = digits.some((digit, index) => {
      const other = Math.floor(right / 10 ** index) % 10;
      return subtract ? digit < other : digit + other >= 10;
    });
    const wantsRegroup = regroup === 'with';
    if (needsRegroup === wantsRegroup) {
      return { left, right, subtract, answer: subtract ? left - right : left + right };
    }
    return null;
  }

  function arithmeticRound(range, operation, regroup, random = Math.random) {
    if (!ranges.includes(range) || !['mixed', 'add', 'subtract'].includes(operation)
      || !['mixed', 'with', 'without'].includes(regroup)) throw new RangeError('Invalid arithmetic level');
    const combinations = shuffleItems([
      ['add', 'without'], ['add', 'with'], ['subtract', 'without'], ['subtract', 'with'],
    ], random).filter(([action, mode]) => (operation === 'mixed' || action === operation) && (regroup === 'mixed' || mode === regroup));
    const tasks = [];
    const seen = new Set();
    for (let index = 0; index < 6; index++) {
      const [action, mode] = combinations[index % combinations.length];
      const base = range === multiDigitMax ? multiDigitBands[index] : 0;
      const upper = range === multiDigitMax && index < multiDigitBands.length - 1 ? multiDigitBands[index + 1] - 1 : range;
      let task;
      for (let tries = 0; tries < 200; tries++) {
        task = arithmeticTask(Math.max(1, base), upper, action, mode, random);
        if (task && !seen.has(`${task.left}:${task.right}:${task.subtract}`)) break;
        task = null;
      }
      if (!task) {
        // A small deterministic search guarantees six distinct questions even with a constant RNG.
        for (let right = 1; right <= 9 && !task; right++) {
          for (let left = 1; left + right <= 20; left++) {
            const add = action === 'add';
            const first = add ? left + base : Math.max(left, right) + base;
            const second = add ? right : Math.min(left, right);
            const needsRegroup = add ? first % 10 + second >= 10 : first % 10 < second;
            if (needsRegroup !== (mode === 'with') || seen.has(`${first}:${second}:${!add}`)) continue;
            task = { left: first, right: second, subtract: !add, answer: add ? first + second : first - second };
            break;
          }
        }
      }
      seen.add(`${task.left}:${task.right}:${task.subtract}`);
      tasks.push(task);
    }
    return tasks;
  }

  function numberChoices(answer, range, random = Math.random) {
    const choices = new Set([answer]);
    for (const delta of shuffleItems([-1, 1, -2, 2, -10, 10, -20, 20], random)) {
      if (answer + delta >= 0 && answer + delta <= range) choices.add(answer + delta);
      if (choices.size === 4) break;
    }
    return shuffleItems(choices, random);
  }

  // The correct choice is listed first and shuffled before it is shown.
  const puzzles = {
    1: [
      ['Следващата фигура', '🔵 🔵 🟡 🔵 🔵 🟡 🔵 🔵 ?', ['🟡', '🔵', '🟢', '🔴'], 'Повтаря се групата „синьо, синьо, жълто“. След двете сини идва жълто.'],
      ['Ред на опашката', 'Рая е пред Иво, а Иво е пред Ники. Кой е по средата?', ['Иво', 'Рая', 'Ники', 'Не може да се разбере'], 'Подредбата е Рая, Иво, Ники.'],
      ['Колко крака?', 'На двора има две кокошки и една котка. Колко крака имат общо?', ['8', '6', '10', '12'], 'Двете кокошки имат 2 + 2 крака, а котката има 4. Общо са 8.'],
      ['Чорапи на тъмно', 'В кутия има 2 сини и 2 зелени чорапа. Колко най-малко трябва да извадиш на тъмно, за да имаш два от един цвят?', ['3', '2', '4', '1'], 'Първите два може да са различни. Третият е син или зелен и съвпада с единия.'],
      ['Кръгът на децата', 'Пет деца стоят в кръг. Когато Мая се премести на мястото на Алекс, а Алекс — на мястото на Мая, колко деца остават в кръга?', ['5', '3', '4', '6'], 'Двете деца само си разменят местата. Всички пет остават в кръга.'],
      ['Празното място', 'По пътеката са изписани числата 2, 4, ?, 8, 10. Кое липсва?', ['6', '5', '7', '9'], 'Всяко следващо число е с 2 по-голямо. След 4 идва 6.'],
      ['Кубчета', 'Боби е построил кула от 7 кубчета. Сваля 2 отгоре и добавя 1 отдолу. Колко кубчета има сега?', ['6', '5', '8', '4'], 'Остават 7 − 2 = 5 кубчета, а добавеното кубче прави 6.'],
    ],
    2: [
      ['Места в театъра', 'Мила е седма отляво и четвърта отдясно. Колко места има в реда?', ['10', '11', '9', '12'], 'Има 6 места вляво от Мила, нейното място и 3 вдясно. Общият брой е 10.'],
      ['Кутии и топки', 'В три кутии има по 2 топки. Преместваш по една топка от първата и втората кутия в третата. Колко топки има в третата?', ['4', '3', '5', '6'], 'В третата са били 2. Прибавяш още 2 и стават 4.'],
      ['По две стъпала', 'От стъпало номер 3 Ани се качва 4 пъти с по 2 стъпала. До кой номер стига?', ['11', '9', '8', '10'], 'Стъпалата, на които стъпва, са 5, 7, 9 и 11.'],
      ['Разменени цифри', 'Като разменим цифрите на 24, с колко се увеличава числото?', ['18', '2', '16', '24'], 'Получава се 42, а 42 − 24 = 18.'],
      ['Мъниста на гривната', 'В гривната се повтарят червено, синьо, зелено. Какъв цвят е осмото мънисто?', ['Синьо', 'Червено', 'Зелено', 'Жълто'], 'След две цели групи имаме 6 мъниста. Седмото е червено, а осмото е синьо.'],
      ['Подаръци', 'Ели, Ива и Дани получават по един различен подарък: книга, топка и пъзел. Ива получава книгата, а Ели няма топка. Кой получава топката?', ['Дани', 'Ели', 'Ива', 'Ива или Ели'], 'Ива има книга, Ели има пъзел, така че топката остава за Дани.'],
      ['Часовник', 'Киното започва в 10:00. Рая пристига 20 минути по-рано. Колко е часът?', ['9:40', '10:20', '9:20', '9:50'], 'Двадесет минути преди 10:00 е 9:40.'],
    ],
    3: [
      ['Две монети', 'Имаш монети от 1, 2, 5 и 10 стотинки, по една от всяка. Колко различни суми можеш да получиш с точно две монети?', ['6', '4', '8', '12'], 'Двойките дават 3, 6, 11, 7, 12 и 15 стотинки. Шестте суми са различни.'],
      ['Нарастващи разлики', 'Кое число продължава редицата 3, 6, 10, 15, 21?', ['28', '26', '27', '30'], 'Разликите са 3, 4, 5, 6. Следващата е 7, затова 21 + 7 = 28.'],
      ['Върволица', 'Петима приятели се нареждат един зад друг. Боби е втори отпред, Мила е втора отзад. Колко деца има между тях?', ['1', '0', '2', '3'], 'Отпред Боби е втори, а Мила — четвърта. Между тях е третото дете.'],
      ['Ограда', 'Правоъгълна градина е дълга 8 м и широка 5 м. Колко метра ограда трябват, ако от едната страна има вход с ширина 1 м?', ['25 м', '26 м', '24 м', '13 м'], 'Обиколката е 8 + 5 + 8 + 5 = 26 м. За входа остава 1 м без ограда.'],
      ['Торбички', '24 бонбона са разпределени поравно в 4 торбички. От всяка торбичка вземат по 2. Колко бонбона остават общо?', ['16', '22', '8', '18'], 'Взети са 4 × 2 = 8 бонбона. Остават 24 − 8 = 16.'],
      ['Плочки', 'Правоъгълник е покрит с 3 реда по 4 плочки. В средния ред махаме двете крайни плочки. Колко остават?', ['10', '8', '9', '11'], 'Първоначално са 3 × 4 = 12. След премахването на две остават 10.'],
      ['Скрити числа', 'Сборът на две числа е 28, а едното е с 4 по-голямо от другото. Кое е по-малкото?', ['12', '14', '16', '10'], 'Ако извадим разликата 4, остават две равни части с общ сбор 24. Всяка е 12.'],
    ],
    4: [
      ['Срещи', 'Шест деца си разменят по едно ръкостискане с всяко друго дете. Колко ръкостискания има?', ['15', '30', '12', '36'], 'Всяко от шестте деца се ръкува с петима. 6 × 5 брои всяка двойка два пъти, затова делим на 2.'],
      ['Книги на рафта', 'Двата рафта имат общо 46 книги. Ако преместиш 5 книги от първия на втория, стават поравно. Колко е имало на първия?', ['28', '23', '25', '33'], 'След преместването има по 23 книги. На първия преди това е имало 23 + 5 = 28.'],
      ['Мрежа от улици', 'До фонтана трябва да минеш точно две пресечки надясно и една нагоре. Колко различни най-кратки маршрута има?', ['3', '2', '4', '6'], 'Стъпката нагоре може да е първа, втора или трета. Останалите две са надясно.'],
      ['Оцветен куб', 'Куб от 27 еднакви кубчета е оцветен отвън. Колко малки кубчета имат точно три оцветени стени?', ['8', '6', '12', '4'], 'Три външни стени се срещат само в ъглите. Кубът има осем ъгъла.'],
      ['Число с остатък', 'Търсим число между 20 и 30. При деление на 4 остатъкът е 1, а при деление на 5 остатъкът е 2. Кое е числото?', ['Няма такова число', '21', '25', '27'], '21, 25 и 29 дават остатък 1 при деление на 4. Остатъците им при деление на 5 са 1, 0 и 4.'],
      ['Ръст', 'Дара е по-висока от Ели. Вики е по-ниска от Ели, но по-висока от Ана. Коя е третата по височина?', ['Вики', 'Дара', 'Ели', 'Ана'], 'От най-високата към най-ниската редът е Дара, Ели, Вики, Ана.'],
      ['Трицифрени числа', 'Колко трицифрени числа могат да се запишат с цифрите 0, 2 и 5, ако всяка участва точно веднъж?', ['4', '6', '3', '2'], 'Първата цифра е 2 или 5, а останалите две цифри могат да се подредят по два начина.'],
    ],
  };

  function logicRound(grade, random = Math.random) {
    if (!Object.hasOwn(puzzles, grade)) throw new RangeError('Invalid grade');
    return shuffleItems(puzzles[grade], random).slice(0, 6).map(([title, prompt, choices, explanation]) => ({
      title, prompt, explanation, choices: shuffleItems(choices, random), answer: choices[0],
    }));
  }

  const content = { arithmeticRound, numberChoices, logicRound, levelLabel };
  if (typeof module !== 'undefined') module.exports = content;
  else window.mathPracticeContent = content;
})();
