(() => {
  const { arithmeticRound, numberChoices, logicRound, levelLabel } = window.mathPracticeContent;
  const modules = [document.getElementById('arithmetic'), document.getElementById('logic')];
  const games = {
    number_bridge: { name: 'Мост на числата', actor: '🦊', finish: '🏡', mission: 'Мостът е преминат!', chime: () => playBingoTap(true) },
    space_mail: { name: 'Космическа поща', actor: '🚀', finish: '🪐', mission: 'Пощата е доставена!', chime: playLetterSound },
    logic_island: { name: 'Остров на загадките', actor: '⛵', finish: '🏝️', mission: 'Съкровището е открито!', chime: () => playTreasureSound('step') },
  };
  const numberFormat = new Intl.NumberFormat('bg-BG', { useGrouping: 'always' });
  const correctPause = 1100;
  const modeDescriptions = {
    learning: 'Обяснения след отговорите. Героят продължава след всяка задача. Резултатът не се записва.',
    competition: 'Само верният отговор придвижва героя. При грешка има звуков сигнал. Резултатът се записва след шест задачи.',
  };
  let game = null;

  modules.forEach(panel => {
    panel.querySelector('.practice-play').innerHTML = `
      <div class="practice-status"><strong class="practice-progress"></strong><span class="practice-score"></span></div>
      <progress class="practice-meter" max="6" value="0" aria-label="Напредък по маршрута"></progress>
      <div class="practice-challenge">
        <h3 class="practice-prompt" id="${panel.id}-prompt" tabindex="-1"></h3>
        <p class="practice-question"></p>
        <form class="practice-answer-form" hidden>
          <label>Твоят отговор <input name="answer" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9]+" maxlength="12" aria-describedby="${panel.id}-prompt" required></label>
          <button type="submit" class="btn">Провери</button>
        </form>
        <div class="practice-options" role="group" aria-label="Възможни отговори" hidden></div>
        <div class="practice-response">
          <span class="practice-celebration" aria-hidden="true" hidden>✨ ⭐ ✨</span>
          <p class="practice-feedback" role="status" aria-live="polite"></p>
        </div>
        <div class="practice-actions">
          <button class="btn practice-next" type="button" hidden>Следваща задача</button>
          <button class="btn btn--ghost practice-restart" type="button">Избери друга игра или ниво</button>
        </div>
      </div>
      <div class="practice-scene" aria-hidden="true">
        <div class="practice-world"><span></span><span></span><span></span></div>
        <div class="practice-route"><span class="practice-actor"></span><span class="practice-destination"></span></div>
        <div class="practice-burst"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      </div>
      <p class="practice-level"></p>`;
    const play = panel.querySelector('.practice-play');
    const setup = panel.querySelector('.practice-setup');
    const mode = setup.elements.playMode;
    const modeHelp = setup.querySelector('.practice-mode-help');
    const showModeHelp = () => { modeHelp.textContent = modeDescriptions[mode.value]; };
    mode.addEventListener('change', showModeHelp);
    showModeHelp();
    panel.querySelector('[data-practice-home]').addEventListener('click', returnToWelcome);
    setup.addEventListener('submit', event => {
      event.preventDefault();
      start(panel, event.currentTarget, event.submitter?.value);
    });
    play.querySelector('.practice-answer-form').addEventListener('submit', event => {
      event.preventDefault();
      const input = event.currentTarget.elements.answer;
      if (game?.play === play && /^[0-9]{1,12}$/.test(input.value)) answer(Number(input.value));
    });
    play.querySelector('.practice-next').addEventListener('click', event => {
      if (game?.play === play && !event.currentTarget.hidden) advance();
    });
    play.querySelector('.practice-restart').addEventListener('click', () => {
      reset();
      panel.querySelector('.practice-picker').focus();
    });
  });

  document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
    if (game && button.dataset.tab !== game.panel.id && !button.hidden) reset();
  }));

  function reset() {
    if (!game) return;
    clearTimeout(game.advanceTimer);
    stopGameAudio();
    game.play.hidden = true;
    game.setup.hidden = false;
    game = null;
  }

  function start(panel, setup, selection) {
    reset();
    const choices = setup.elements;
    const logic = panel.id === 'logic';
    const key = logic ? 'logic_island' : selection || 'number_bridge';
    if (!Object.hasOwn(games, key)) return;
    const range = logic ? null : Number(choices.range.value);
    const practiceLevel = logic ? `grade:${choices.grade.value}`
      : `${range}:${choices.operation.value}:${choices.regroup.value}`;
    const tasks = logic ? logicRound(choices.grade.value)
      : arithmeticRound(range, choices.operation.value, choices.regroup.value);
    const play = panel.querySelector('.practice-play');
    const competing = choices.playMode.value === 'competition';
    const className = window.accessControl?.getStudentSession()?.className || '';
    const classGrade = className.match(/^\s*([1-4])(?!\d)/)?.[1];
    const visualPraiseOnly = logic ? choices.grade.value === '1' : classGrade ? classGrade === '1' : range === 20;
    game = { panel, play, setup, key, range, visualPraiseOnly, practiceLevel, competing, tasks, index: 0, correct: 0, firstTry: 0, startedAt: Date.now() };
    play.dataset.game = key;
    play.querySelector('.practice-level').textContent = `${competing ? 'Състезание' : 'Обучение'} · ${levelLabel(practiceLevel)}`;
    play.querySelector('.practice-actor').textContent = games[key].actor;
    play.querySelector('.practice-destination').textContent = games[key].finish;
    setup.hidden = true;
    play.hidden = false;
    moveScene(0);
    showTask();
    panel.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function moveScene(completed) {
    game.play.querySelector('.practice-route').style.setProperty('--step', `${completed / game.tasks.length * 100}%`);
    game.play.querySelector('.practice-meter').value = completed;
  }

  function advance() {
    game.index++;
    showTask(true);
  }

  function showTask(focusAnswer = false) {
    const { play, tasks, index, key } = game;
    const task = tasks[index];
    const prompt = play.querySelector('.practice-prompt');
    const options = play.querySelector('.practice-options');
    const form = play.querySelector('.practice-answer-form');
    game.answered = false;
    play.querySelector('.practice-scene').dataset.outcome = '';
    play.querySelector('.practice-progress').textContent = `Задача ${index + 1} от ${tasks.length}`;
    play.querySelector('.practice-score').textContent = `Верни: ${game.correct}`;
    if (task.title) {
      prompt.textContent = task.title;
    } else {
      const operands = [task.left, task.right].map(number => {
        const element = document.createElement('span');
        element.className = 'practice-number';
        element.textContent = numberFormat.format(number);
        return element;
      });
      prompt.replaceChildren(operands[0], ` ${task.subtract ? '−' : '+'} `, operands[1], ' = ?');
    }
    play.querySelector('.practice-question').textContent = task.prompt || '';
    play.querySelector('.practice-feedback').textContent = '';
    play.querySelector('.practice-celebration').hidden = true;
    play.querySelector('.practice-next').hidden = true;
    form.reset();
    form.hidden = key !== 'number_bridge';
    options.hidden = !form.hidden;
    options.replaceChildren();
    if (!options.hidden) {
      for (const choice of task.choices || numberChoices(task.answer, game.range)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'practice-option';
        button.textContent = typeof choice === 'number' ? numberFormat.format(choice) : choice;
        button.addEventListener('click', () => answer(choice, button));
        options.append(button);
      }
    }
    if (focusAnswer && !form.hidden) form.elements.answer.focus();
    else prompt.focus();
  }

  function answer(value, choiceButton) {
    if (!game || game.answered || !game.panel.classList.contains('active')) return;
    const { play, tasks, index, key, competing, visualPraiseOnly } = game;
    const task = tasks[index];
    const correct = value === task.answer;
    const lastTask = index + 1 === tasks.length;
    game.answered = true;
    if (correct) {
      game.correct++;
      game.firstTry++;
      if (competing) addStars(2);
    }
    const reached = !competing || game.correct === tasks.length;
    playPracticeSound(key, correct, lastTask && reached);
    const scene = play.querySelector('.practice-scene');
    scene.dataset.outcome = correct ? 'correct' : 'incorrect';
    moveScene(competing ? game.correct : index + 1);
    const form = play.querySelector('.practice-answer-form');
    form.hidden = true;
    const options = play.querySelectorAll('.practice-option');
    for (const option of options) {
      option.disabled = true;
      if (option.textContent === (typeof task.answer === 'number' ? numberFormat.format(task.answer) : task.answer)) option.classList.add('correct');
    }
    if (choiceButton && !correct) choiceButton.classList.add('incorrect');

    const expected = typeof task.answer === 'number' ? numberFormat.format(task.answer) : task.answer;
    const feedback = play.querySelector('.practice-feedback');
    const correction = competing ? `Оставаш на място. Правилен отговор: ${expected}.` : `Правилен отговор: ${expected}.`;
    const explanation = task.explanation || '';
    const visualOnly = correct && visualPraiseOnly;
    play.querySelector('.practice-celebration').hidden = !correct;
    feedback.textContent = visualOnly ? '' : `${correct ? praise() : correction} ${explanation}`.trim();
    play.querySelector('.practice-score').textContent = `Верни: ${game.correct}`;
    if (!lastTask) {
      if (correct) {
        const currentGame = game;
        const delay = explanation && !visualOnly ? Math.max(2600, Math.min(7800, 1000 + explanation.length * 38)) : correctPause;
        game.advanceTimer = setTimeout(() => {
          if (game === currentGame) advance();
        }, delay);
      } else {
        const next = play.querySelector('.practice-next');
        next.hidden = false;
        next.focus();
      }
      return;
    }

    play.querySelector('.practice-progress').textContent = reached && !visualPraiseOnly ? games[key].mission : 'Край на играта';
    play.querySelector('.practice-score').textContent = `${game.correct} / ${tasks.length}`;
    const restart = play.querySelector('.practice-restart');
    restart.focus();
    if (competing) saveResult(games[key].name, game.correct, tasks.length, game.correct * 2, game);
  }

  function playPracticeSound(key, correct, finished) {
    try {
      if (!correct) playWrongAnswerSound();
      else if (finished) playCheerfulApplause();
      else games[key].chime();
    } catch { /* Keep the answer flow working if the browser blocks audio. */ }
  }

  window.mathPractice = Object.freeze({ reset });

  const arithmeticTab = document.querySelector('[data-tab="arithmetic"]');
  arithmeticTab.disabled = false;
  document.querySelector('[data-tab="logic"]').disabled = false;

  function openNumberBridge() {
    if (window.location.hash !== '#most-na-chislata') return;
    arithmeticTab.click();
    const setup = document.getElementById('arithmeticSetup');
    setup.reset();
    setup.elements.playMode.dispatchEvent(new Event('change'));
    start(modules[0], setup, 'number_bridge');
  }

  openNumberBridge();
  window.addEventListener('hashchange', openNumberBridge);
})();
