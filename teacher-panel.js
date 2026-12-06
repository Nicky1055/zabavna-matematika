(() => {
  const GAME_NAMES = Object.freeze({
    training: 'Тренировка',
    bingo: 'Бинго',
    families: 'Семейства',
    robot: 'Грешката на робота',
    treasure: 'Съкровище',
    secret_code: 'Таен код',
    balloons: 'Балони',
    number_bridge: 'Мост на числата',
    space_mail: 'Космическа поща',
    logic_island: 'Остров на загадките',
  });

  const panelState = {
    profile: null,
    classes: [],
    selectedClass: null,
    students: [],
    results: [],
    journalUpdatedAt: null,
    passwordRecoveryActive: false,
    authRevision: 0,
    classesRequest: 0,
    comparisonRequest: 0,
    classSelection: 0,
    studentsRequest: 0,
    journalRequest: 0,
    pinStudentId: null,
    pinChangeRequest: 0,
  };

  function element(id) {
    return document.getElementById(id);
  }

  function escapeText(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function setMessage(target, message, type = '') {
    const node = typeof target === 'string' ? element(target) : target;
    if (!node) return;
    node.textContent = message || '';
    node.className = `feedback ${type}`.trim();
  }

  function friendlyError(result, fallback) {
    if (!result) return fallback;
    if (result.reason === 'not_configured') return 'Онлайн връзката още не е настроена.';
    if (result.reason === 'no_session') return 'Влезте в учителския си профил.';
    if (result.reason === 'missing_fields') return 'Попълнете всички полета.';
    if (result.reason === 'missing_email') return 'Въведете имейла на учителския профил.';
    if (result.reason === 'invalid_email') return 'Въведете валиден имейл адрес.';
    if (result.reason === 'weak_password') return 'Паролата трябва да съдържа поне 8 знака.';
    if (result.reason === 'invalid_student_data') return 'Попълнете номер в класа, име на ученика и ПИН код от 4 цифри.';
    if (result.reason === 'invalid_pin') return 'Въведете ПИН код от 4 цифри.';
    if (result.reason === 'pin_in_use') return 'Този ПИН код вече се използва от друг ученик в класа. Изберете различен.';
    if (result.reason === 'forbidden') return 'Нямате достъп до тази информация.';
    if (result.reason === 'not_found') return 'Записът не беше намерен или нямате достъп до него.';

    const message = result.error && result.error.message ? result.error.message.toLowerCase() : '';
    if (message.includes('invalid login credentials')) return 'Имейлът или паролата не са правилни.';
    if (message.includes('email not confirmed')) return 'Потвърдете имейла си и опитайте отново.';
    if (message.includes('already registered')) return 'Вече има регистрация с този имейл.';
    if (message.includes('rate limit') || (result.error && result.error.status === 429)) {
      return 'Изпратени са твърде много писма. Изчакайте няколко минути и опитайте отново.';
    }
    if (message.includes('same password')) return 'Новата парола трябва да е различна от досегашната.';
    if (message.includes('duplicate') || (result.error && result.error.code === '23505')) {
      return 'Вече има такъв запис. Проверете въведените данни.';
    }
    if (result.error && result.error.code === '23503') {
      return 'Записът има свързани резултати и не може да бъде изтрит безопасно.';
    }
    return fallback;
  }

  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = busyText;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.originalText || button.textContent;
      button.disabled = false;
      delete button.dataset.originalText;
    }
  }

  function showAuthMode(mode) {
    const isLogin = mode === 'login';
    panelState.passwordRecoveryActive = false;
    element('teacherAuthSwitch').hidden = false;
    element('teacherLoginForm').hidden = !isLogin;
    element('teacherRegisterForm').hidden = isLogin;
    element('teacherPasswordUpdateForm').hidden = true;
    element('showTeacherLoginBtn').classList.toggle('active', isLogin);
    element('showTeacherRegisterBtn').classList.toggle('active', !isLogin);
    element('showTeacherLoginBtn').setAttribute('aria-selected', String(isLogin));
    element('showTeacherRegisterBtn').setAttribute('aria-selected', String(!isLogin));
    setMessage('teacherAuthMessage', '');
  }

  function showPasswordUpdateMode() {
    panelState.passwordRecoveryActive = true;
    panelState.profile = null;
    clearWorkspace();
    clearAuthForms();
    element('teacherAuthPanel').hidden = false;
    element('teacherDashboard').hidden = true;
    element('teacherAuthSwitch').hidden = true;
    element('teacherLoginForm').hidden = true;
    element('teacherRegisterForm').hidden = true;
    element('teacherPasswordUpdateForm').hidden = false;
    announceTeacherAccess(null);
    document.querySelector('.tab[data-tab="teacher"]')?.click();
    setMessage('teacherAuthMessage', 'Връзката е потвърдена. Задайте нова парола.', 'good');
    window.setTimeout(() => element('teacherNewPassword').focus(), 0);
  }

  function announceTeacherAccess(profile) {
    window.dispatchEvent(new CustomEvent('math:teacher-access', { detail: { profile: profile || null } }));
  }

  function clearAuthForms() {
    ['teacherLoginForm', 'teacherRegisterForm', 'teacherPasswordUpdateForm'].forEach(id => {
      const form = element(id);
      form.querySelectorAll('input').forEach(input => {
        input.defaultValue = '';
        input.removeAttribute('value');
        input.value = '';
      });
      form.reset();
    });
  }

  function invalidateAuthState() {
    panelState.authRevision += 1;
    clearAuthForms();
    clearWorkspace();
  }

  function clearWorkspace() {
    closeStudentPinForm();
    panelState.classesRequest += 1;
    panelState.comparisonRequest += 1;
    panelState.classSelection += 1;
    panelState.studentsRequest += 1;
    panelState.journalRequest += 1;
    panelState.classes = [];
    panelState.selectedClass = null;
    panelState.students = [];
    panelState.results = [];
    panelState.journalUpdatedAt = null;
    element('onlineJournalUpdatedAt').textContent = '';
    element('onlineJournalUpdatedAt').hidden = true;
    ['teacherClassList', 'classStudentRows', 'onlineJournalRows', 'classGameCountsRows'].forEach(id => { element(id).innerHTML = ''; });
    renderClassAssessment(null);
    element('classGameCountsTable').hidden = true;
    element('adminUnassignedGames').hidden = true;
    setMessage('classGameCountsMessage', '');
    setButtonBusy(element('refreshClassGameCountsBtn'), false);
    ['selected-class-title', 'selectedClassSchool', 'selectedClassCode', 'selectedClassCreatedAt', 'selectedClassEarlierGames',
      'teacherProfileName', 'teacherProfileSchool', 'teacherRoleBadge',
      'adminTeacherCount', 'adminClassCount', 'adminStudentCount', 'adminGameCount'].forEach(id => {
      element(id).textContent = '';
    });
    ['createClassForm', 'addStudentForm'].forEach(id => {
      element(id).reset();
      element(id).hidden = true;
    });
    element('newStudentPin').value = '';
    element('newStudentPin').type = 'password';
    element('showStudentPinBtn').setAttribute('aria-pressed', 'false');
    element('classDetail').hidden = true;
    element('classEmptyState').hidden = false;
    element('onlineJournal').hidden = true;
    element('adminOverview').hidden = true;
    ['classRoster', 'classSettings', 'journalDetails', 'classComparison', 'adminOverview'].forEach(id => {
      element(id).open = false;
    });
    setButtonBusy(element('loadOnlineJournalBtn'), false);
    ['classFormMessage', 'studentFormMessage', 'onlineJournalMessage'].forEach(id => setMessage(id, ''));
  }

  function isCurrentTeacher(revision, classId) {
    return Boolean(panelState.profile) && revision === panelState.authRevision
      && (classId === undefined || panelState.selectedClass?.id === classId);
  }

  function showSignedOut() {
    invalidateAuthState();
    panelState.passwordRecoveryActive = false;
    panelState.profile = null;
    panelState.classes = [];
    panelState.selectedClass = null;
    panelState.students = [];
    panelState.results = [];
    element('teacherAuthPanel').hidden = false;
    element('teacherDashboard').hidden = true;
    element('adminOverview').hidden = true;
    showAuthMode('login');
    announceTeacherAccess(null);
  }

  function showSignedIn(profile) {
    clearAuthForms();
    if (panelState.profile?.id !== profile.id) clearWorkspace();
    panelState.profile = profile;
    element('teacherAuthPanel').hidden = true;
    element('teacherDashboard').hidden = false;
    element('teacherProfileName').textContent = profile.full_name || 'Учител';
    element('teacherProfileSchool').textContent = profile.school_name || 'Без посочено училище';
    element('teacherRoleBadge').textContent = profile.role === 'admin' ? 'Администратор' : 'Учител';
    element('teacher-classes-title').textContent = profile.role === 'admin' ? 'Всички класове' : 'Моите класове';
    element('newClassSchool').value = profile.school_name || '';
    element('newClassSchool').readOnly = profile.role !== 'admin';
    element('adminOverview').hidden = profile.role !== 'admin';
    announceTeacherAccess(profile);
  }

  async function refreshAuthState() {
    if (!window.authService) return;
    const revision = ++panelState.authRevision;
    const result = await window.authService.getCurrentProfile();
    // A response started before logout must not restore the previous account.
    if (revision !== panelState.authRevision || panelState.passwordRecoveryActive) return;
    if (!result.ok) {
      showSignedOut();
      return;
    }

    showSignedIn(result.profile);
    await Promise.all([
      loadClasses(),
      loadClassGameCounts(),
      result.profile.role === 'admin' ? loadAdminOverview() : null,
    ]);
  }

  async function loadClassGameCounts() {
    if (!panelState.profile) return;
    const revision = panelState.authRevision;
    const request = ++panelState.comparisonRequest;
    const button = element('refreshClassGameCountsBtn');
    setButtonBusy(button, true, 'Зареждане...');
    setMessage('classGameCountsMessage', '');
    const result = await window.dbService.getClassGameCounts();
    if (!isCurrentTeacher(revision) || request !== panelState.comparisonRequest) return;
    setButtonBusy(button, false);

    if (!result.ok) {
      setMessage('classGameCountsMessage', 'Сравнението на класовете не можа да се зареди.', 'bad');
      return;
    }
    element('classGameCountsRows').innerHTML = result.data.map(item => [
      '<tr>',
      `<th scope="row">${escapeText(item.class_name)}</th>`,
      `<td>${escapeText(item.school_name || '—')}</td>`,
      `<td>${escapeText(item.academic_year || '—')}</td>`,
      `<td><strong>${escapeText(item.assessed_games ?? '—')}</strong></td>`,
      `<td>${escapeText(item.historical_records ?? item.game_count)}</td>`,
      '</tr>',
    ].join('')).join('');
    element('classGameCountsTable').hidden = !result.data.length;
    if (!result.data.length) setMessage('classGameCountsMessage', 'Все още няма класове за сравнение.');
  }

  function renderClassList() {
    const list = element('teacherClassList');
    if (!panelState.classes.length) {
      list.innerHTML = '<div class="teacher-empty-state teacher-empty-state--small"><strong>Няма създадени класове</strong><span>Добавете първия клас от бутона по-горе.</span></div>';
      return;
    }

    list.innerHTML = panelState.classes.map(classItem => {
      const active = panelState.selectedClass && panelState.selectedClass.id === classItem.id;
      return [
        `<button class="teacher-class-button${active ? ' active' : ''}" type="button" data-class-id="${escapeText(classItem.id)}" aria-pressed="${Boolean(active)}">`,
        '<span>',
        `<strong>${escapeText(classItem.class_name)}</strong><small>${escapeText(classItem.school_name)}</small>`,
        `<small>Записи в дневника: ${escapeText(classItem.gameCount ?? '—')}</small>`,
        '</span>',
        '</button>',
      ].join('');
    }).join('');
  }

  async function loadClasses(preferredClassId = null) {
    const revision = panelState.authRevision;
    const request = ++panelState.classesRequest;
    if (!panelState.profile) return;
    const result = await window.dbService.getTeacherClasses();
    if (!isCurrentTeacher(revision) || request !== panelState.classesRequest) return;
    if (!result.ok) {
      setMessage('classFormMessage', friendlyError(result, 'Класовете не можаха да се заредят.'), 'bad');
      return;
    }

    panelState.classes = result.data;
    const selectedId = preferredClassId || (panelState.selectedClass && panelState.selectedClass.id);
    panelState.selectedClass = panelState.classes.find(item => item.id === selectedId) || null;
    renderClassList();

    if (panelState.selectedClass) {
      await selectClass(panelState.selectedClass.id);
    } else {
      element('classEmptyState').hidden = false;
      element('classDetail').hidden = true;
    }
  }

  function renderStudents() {
    const rows = element('classStudentRows');
    const empty = element('studentEmptyState');
    empty.hidden = panelState.students.length > 0;
    rows.innerHTML = panelState.students.map(student => [
      '<tr>',
      `<td>${escapeText(student.student_number)}</td>`,
      `<td>${escapeText(student.display_name)}</td>`,
      '<td class="teacher-action-column">',
      '<div class="teacher-student-actions">',
      `<button class="teacher-pin-change-button" type="button" data-change-student-pin-id="${escapeText(student.id)}" aria-label="Смени ПИН на ${escapeText(student.display_name)}">Смени ПИН</button>`,
      `<button class="teacher-delete-button" type="button" data-delete-student-id="${escapeText(student.id)}" aria-label="Изтрий ${escapeText(student.display_name)}">Изтрий</button>`,
      '</div>',
      '</td>',
      '</tr>',
    ].join('')).join('');
  }

  function closeStudentPinForm() {
    panelState.pinStudentId = null;
    panelState.pinChangeRequest += 1;
    element('changeStudentPinForm').hidden = true;
    element('changedStudentPin').value = '';
    element('changeStudentPinName').textContent = '';
    setMessage('changeStudentPinMessage', '');
    setButtonBusy(element('changeStudentPinForm').querySelector('button[type="submit"]'), false);
  }

  async function loadStudents() {
    if (!panelState.selectedClass) return;
    const revision = panelState.authRevision;
    const classId = panelState.selectedClass.id;
    const request = ++panelState.studentsRequest;
    const result = await window.dbService.getStudentsByClass(classId);
    if (!isCurrentTeacher(revision, classId) || request !== panelState.studentsRequest) return;
    if (!result.ok) {
      setMessage('studentFormMessage', friendlyError(result, 'Учениците не можаха да се заредят.'), 'bad');
      return;
    }
    panelState.students = result.data;
    renderStudents();
  }

  async function selectClass(classId) {
    const selected = panelState.classes.find(item => item.id === classId);
    if (!selected) return;

    closeStudentPinForm();
    panelState.classSelection += 1;
    panelState.selectedClass = selected;
    panelState.journalRequest += 1;
    panelState.students = [];
    panelState.results = [];
    panelState.journalUpdatedAt = null;
    element('onlineJournalUpdatedAt').textContent = '';
    element('onlineJournalUpdatedAt').hidden = true;
    renderStudents();
    renderOnlineJournal();
    renderClassAssessment(null);
    setButtonBusy(element('loadOnlineJournalBtn'), false);
    renderClassList();
    element('classEmptyState').hidden = true;
    element('classDetail').hidden = false;
    element('selected-class-title').textContent = selected.class_name;
    element('selectedClassSchool').textContent = selected.school_name;
    element('selectedClassCreatedAt').textContent = `Създаден на: ${formatPlayedAt(selected.created_at)}`;
    element('selectedClassCode').textContent = selected.class_code;
    element('onlineJournal').hidden = true;
    ['classRoster', 'classSettings', 'journalDetails'].forEach(id => {
      element(id).open = false;
    });
    element('loadOnlineJournalBtn').textContent = 'Отвори дневника';
    element('addStudentForm').hidden = true;
    setMessage('studentFormMessage', '');
    setMessage('onlineJournalMessage', '');
    await Promise.all([loadStudents(), loadEarlierGames(selected)]);
  }

  async function loadEarlierGames(selected) {
    const status = element('selectedClassEarlierGames');
    status.hidden = true;
    status.textContent = '';
    if (panelState.profile?.role !== 'admin' || !selected.created_at) return;

    const revision = panelState.authRevision;
    const selection = panelState.classSelection;
    const result = await window.dbService.getGamesBeforeClassCreation(selected.id, selected.created_at);
    if (!isCurrentTeacher(revision, selected.id) || selection !== panelState.classSelection) return;
    if (result.ok) {
      const { total, unassigned, selectedClass } = result.data;
      status.textContent = `Игри преди създаването: ${total}. От тях без клас: ${unassigned}, към този клас: ${selectedClass}.`;
    } else {
      status.textContent = 'Броят на игрите преди създаването на класа не можа да се зареди.';
    }
    status.hidden = false;
  }

  function formatPlayedAt(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('bg-BG', { dateStyle: 'short', timeStyle: 'short' });
  }

  function formatSeconds(value) {
    const seconds = Math.max(0, Number(value) || 0);
    const minutes = Math.floor(seconds / 60);
    const rest = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  function renderOnlineJournal() {
    const rows = element('onlineJournalRows');
    const empty = element('onlineJournalEmpty');
    empty.hidden = panelState.results.length > 0;
    rows.innerHTML = panelState.results.map(result => [
      '<tr>',
      `<td>${escapeText(formatPlayedAt(result.played_at))}</td>`,
      `<td>${escapeText(result.student_name || 'Ученик')}</td>`,
      `<td>${escapeText(GAME_NAMES[result.game_key] || result.game_key)}${result.practice_level && window.mathPracticeContent ? `<small class="practice-journal-level">${escapeText(window.mathPracticeContent.levelLabel(result.practice_level))}</small>` : ''}</td>`,
      `<td>${escapeText(result.score)}/${escapeText(result.total_questions)}</td>`,
      `<td>${result.first_try_correct == null ? 'Стар запис' : `${escapeText(result.first_try_correct)}/${escapeText(result.total_questions)}`}</td>`,
      `<td>${escapeText(result.stars)}</td>`,
      `<td>${result.first_try_correct == null ? '—' : escapeText(formatSeconds(result.time_spent_seconds))}</td>`,
      '</tr>',
    ].join('')).join('');
  }

  function renderClassAssessment(result) {
    const data = result?.ok ? result.data : [];
    element('classAssessmentRows').innerHTML = data.map(student => {
      const tasks = student.tasks;
      const firstTry = tasks ? `${student.first_try}/${tasks} (${Math.round(student.first_try * 100 / tasks)}%)` : '—';
      return [
        '<tr>',
        `<th scope="row">${escapeText(student.display_name)}</th>`,
        `<td>${escapeText(student.games)}</td>`,
        `<td>${tasks ? `${escapeText(student.correct)}/${escapeText(tasks)}` : '—'}</td>`,
        `<td>${escapeText(firstTry)}</td>`,
        '</tr>',
      ].join('');
    }).join('');
    element('classAssessmentTable').hidden = !data.length;
    setMessage('classAssessmentMessage', result && !result.ok ? 'Справката по ученици не можа да се зареди.' : '', result && !result.ok ? 'bad' : '');
  }

  async function loadOnlineJournal() {
    if (!panelState.selectedClass) return;
    const revision = panelState.authRevision;
    const classId = panelState.selectedClass.id;
    const request = ++panelState.journalRequest;
    const button = element('loadOnlineJournalBtn');
    setButtonBusy(button, true, 'Зареждане...');
    setMessage('onlineJournalMessage', '');

    const [result, assessment] = await Promise.all([
      window.dbService.getClassResults(classId),
      window.dbService.getClassAssessment(classId),
    ]);
    if (!isCurrentTeacher(revision, classId) || request !== panelState.journalRequest) return;
    setButtonBusy(button, false);
    if (!result.ok) {
      setMessage('onlineJournalMessage', friendlyError(result, 'Онлайн дневникът не можа да се зареди.'), 'bad');
      return;
    }

    const previousIds = new Set(panelState.results.map(item => item.id));
    const newCount = result.data.filter(item => !previousIds.has(item.id)).length;
    const message = !panelState.journalUpdatedAt
      ? 'Дневникът е зареден.'
      : newCount === 0
        ? 'Дневникът е обновен. Няма нови резултати.'
        : newCount === 1
          ? 'Дневникът е обновен. Добавен е 1 нов резултат.'
          : `Дневникът е обновен. Добавени са ${newCount} нови резултата.`;
    panelState.results = result.data;
    panelState.journalUpdatedAt = new Date();
    if (Number.isSafeInteger(result.count) && panelState.selectedClass.gameCount !== result.count) {
      panelState.selectedClass.gameCount = result.count;
      renderClassList();
    }
    renderOnlineJournal();
    renderClassAssessment(assessment);
    element('onlineJournal').hidden = false;
    button.textContent = 'Обнови дневника';
    setMessage('onlineJournalMessage', message, 'good');
    const updatedAt = element('onlineJournalUpdatedAt');
    updatedAt.textContent = `Последно успешно обновяване: ${panelState.journalUpdatedAt.toLocaleString('bg-BG', { dateStyle: 'short', timeStyle: 'medium' })}`;
    updatedAt.hidden = false;
  }

  async function loadAdminOverview() {
    const revision = panelState.authRevision;
    if (panelState.profile?.role !== 'admin') return;
    const result = await window.dbService.getAdminOverview();
    if (!isCurrentTeacher(revision) || panelState.profile.role !== 'admin') return;
    if (!result.ok) return;
    element('adminTeacherCount').textContent = result.data.teachers;
    element('adminClassCount').textContent = result.data.classes;
    element('adminStudentCount').textContent = result.data.students;
    element('adminGameCount').textContent = result.data.games;
    const unassigned = element('adminUnassignedGames');
    unassigned.textContent = `Записани игри без посочен клас: ${result.data.unassignedGames}.`;
    unassigned.hidden = !(result.data.unassignedGames > 0);
  }

  function bindAuthEvents() {
    document.querySelector('.tab[data-tab="teacher"]')?.addEventListener('click', () => {
      if (panelState.profile) void refreshAuthState();
      else clearAuthForms();
    });
    element('showTeacherLoginBtn').addEventListener('click', () => showAuthMode('login'));
    element('showTeacherRegisterBtn').addEventListener('click', () => showAuthMode('register'));

    element('forgotTeacherPasswordBtn').addEventListener('click', async event => {
      const button = event.currentTarget;
      setButtonBusy(button, true, 'Изпращане...');
      setMessage('teacherAuthMessage', '');
      const result = await window.authService.requestPasswordReset(element('teacherLoginEmail').value);
      setButtonBusy(button, false);
      if (!result.ok) {
        setMessage('teacherAuthMessage', friendlyError(result, 'Писмото за нова парола не можа да бъде изпратено.'), 'bad');
        return;
      }
      setMessage('teacherAuthMessage', 'Ако има профил с този имейл, изпратихме връзка за задаване на нова парола. Проверете и папка „Спам“.', 'good');
    });

    element('resendTeacherConfirmationBtn').addEventListener('click', async event => {
      const button = event.currentTarget;
      setButtonBusy(button, true, 'Изпращане...');
      setMessage('teacherAuthMessage', '');
      const result = await window.authService.resendTeacherConfirmation(element('teacherLoginEmail').value);
      setButtonBusy(button, false);
      if (!result.ok) {
        setMessage('teacherAuthMessage', friendlyError(result, 'Писмото за потвърждение не можа да бъде изпратено.'), 'bad');
        return;
      }
      setMessage('teacherAuthMessage', 'Изпратихме ново писмо за потвърждение. Проверете входящата поща и папка „Спам“.', 'good');
    });

    element('teacherPasswordUpdateForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const password = element('teacherNewPassword').value;
      const confirmation = element('teacherNewPasswordConfirm').value;
      if (password.length < 8) {
        setMessage('teacherAuthMessage', 'Новата парола трябва да съдържа поне 8 знака.', 'bad');
        element('teacherNewPassword').focus();
        return;
      }
      if (password !== confirmation) {
        setMessage('teacherAuthMessage', 'Двете пароли не съвпадат.', 'bad');
        element('teacherNewPasswordConfirm').focus();
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      setButtonBusy(button, true, 'Запазване...');
      setMessage('teacherAuthMessage', '');
      const result = await window.authService.updateTeacherPassword(password);
      setButtonBusy(button, false);
      if (!result.ok) {
        setMessage('teacherAuthMessage', friendlyError(result, 'Новата парола не можа да бъде запазена.'), 'bad');
        return;
      }

      const logoutResult = await window.authService.logoutTeacher();
      if (!logoutResult.ok) {
        clearAuthForms();
        setMessage('teacherAuthMessage', 'Паролата е сменена, но защитената сесия не можа да бъде затворена. Натиснете „Назад към входа“ и опитайте отново.', 'bad');
        return;
      }
      showSignedOut();
      setMessage('teacherAuthMessage', 'Паролата е сменена. Влезте с новата парола.', 'good');
    });

    element('cancelTeacherPasswordUpdateBtn').addEventListener('click', async () => {
      const result = await window.authService.logoutTeacher();
      if (!result.ok) {
        setMessage('teacherAuthMessage', friendlyError(result, 'Защитената сесия не можа да бъде затворена. Опитайте отново.'), 'bad');
        return;
      }
      showSignedOut();
    });

    element('teacherLoginForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const password = element('teacherLoginPassword').value;
      if (password.length < 8) {
        setMessage('teacherAuthMessage', 'Паролата трябва да съдържа поне 8 знака.', 'bad');
        element('teacherLoginPassword').focus();
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      setButtonBusy(button, true, 'Влизане...');
      setMessage('teacherAuthMessage', '');
      const result = await window.authService.loginTeacher(
        element('teacherLoginEmail').value,
        password,
      );
      setButtonBusy(button, false);

      if (!result.ok) {
        setMessage('teacherAuthMessage', friendlyError(result, 'Входът не беше успешен.'), 'bad');
        return;
      }

      clearAuthForms();
      await refreshAuthState();
    });

    element('teacherRegisterForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const password = element('teacherRegisterPassword').value;
      if (password.length < 8) {
        setMessage('teacherAuthMessage', 'Паролата трябва да съдържа поне 8 знака.', 'bad');
        element('teacherRegisterPassword').focus();
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      setButtonBusy(button, true, 'Създаване...');
      setMessage('teacherAuthMessage', '');
      const result = await window.authService.registerTeacher(
        element('teacherRegisterEmail').value,
        password,
        element('teacherRegisterName').value,
        element('teacherRegisterSchool').value,
      );
      setButtonBusy(button, false);

      if (!result.ok) {
        setMessage('teacherAuthMessage', friendlyError(result, 'Регистрацията не беше успешна.'), 'bad');
        return;
      }

      clearAuthForms();
      if (result.requiresEmailConfirmation) {
        showAuthMode('login');
        setMessage('teacherAuthMessage', 'Регистрацията е готова. Проверете имейла си и потвърдете профила.', 'good');
      } else {
        await refreshAuthState();
      }
    });

    element('teacherLogoutBtn').addEventListener('click', async () => {
      const button = element('teacherLogoutBtn');
      setButtonBusy(button, true, 'Излизане...');
      try {
        await window.accessControl.switchToGuest();
      } finally {
        setButtonBusy(button, false);
      }
    });
  }

  function bindClassEvents() {
    element('showCreateClassBtn').addEventListener('click', () => {
      element('createClassForm').hidden = false;
      element('newClassName').focus();
    });
    element('cancelCreateClassBtn').addEventListener('click', () => {
      element('createClassForm').hidden = true;
      setMessage('classFormMessage', '');
    });

    element('createClassForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const revision = panelState.authRevision;
      const button = form.querySelector('button[type="submit"]');
      setButtonBusy(button, true, 'Създаване...');
      setMessage('classFormMessage', '');
      const result = await window.dbService.createClass(
        element('newClassName').value,
        element('newClassSchool').value,
      );
      setButtonBusy(button, false);

      if (!isCurrentTeacher(revision)) return;

      if (!result.ok) {
        setMessage('classFormMessage', friendlyError(result, 'Класът не можа да се създаде.'), 'bad');
        return;
      }

      form.reset();
      element('newClassSchool').value = panelState.profile.school_name || '';
      form.hidden = true;
      setMessage('classFormMessage', `Класът е създаден с код ${result.data.class_code}.`, 'good');
      await loadClasses(result.data.id);
      if (isCurrentTeacher(revision)) await loadClassGameCounts();
      if (isCurrentTeacher(revision) && panelState.profile.role === 'admin') await loadAdminOverview();
    });

    element('teacherClassList').addEventListener('click', event => {
      const button = event.target.closest('[data-class-id]');
      if (!button) return;
      void selectClass(button.dataset.classId);
      element('loadOnlineJournalBtn').focus();
    });

    element('showAddStudentBtn').addEventListener('click', () => {
      closeStudentPinForm();
      element('addStudentForm').hidden = false;
      element('newStudentNumber').focus();
    });
    element('cancelAddStudentBtn').addEventListener('click', () => {
      element('addStudentForm').hidden = true;
      setMessage('studentFormMessage', '');
    });

    const studentPinInput = element('newStudentPin');
    const showStudentPinBtn = element('showStudentPinBtn');
    const showStudentPin = () => {
      studentPinInput.type = 'text';
      showStudentPinBtn.setAttribute('aria-pressed', 'true');
    };
    const hideStudentPin = () => {
      studentPinInput.type = 'password';
      showStudentPinBtn.setAttribute('aria-pressed', 'false');
    };

    studentPinInput.addEventListener('input', event => {
      event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 4);
    });
    showStudentPinBtn.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      showStudentPin();
    });
    showStudentPinBtn.addEventListener('pointerup', hideStudentPin);
    showStudentPinBtn.addEventListener('pointercancel', hideStudentPin);
    showStudentPinBtn.addEventListener('lostpointercapture', hideStudentPin);
    showStudentPinBtn.addEventListener('blur', hideStudentPin);
    showStudentPinBtn.addEventListener('keydown', event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      showStudentPin();
    });
    showStudentPinBtn.addEventListener('keyup', event => {
      if (event.key === ' ' || event.key === 'Enter') hideStudentPin();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hideStudentPin();
    });
    window.addEventListener('blur', hideStudentPin);

    element('addStudentForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!panelState.selectedClass) return;
      const form = event.currentTarget;
      const revision = panelState.authRevision;
      const classId = panelState.selectedClass.id;
      const studentNumber = Number(element('newStudentNumber').value);
      const studentName = element('newStudentName').value.trim();
      const pinCode = element('newStudentPin').value.trim();

      if (!Number.isInteger(studentNumber) || studentNumber < 1 || !studentName || !/^\d{4}$/.test(pinCode)) {
        setMessage('studentFormMessage', 'Попълнете номер в класа, име на ученика и ПИН код от 4 цифри.', 'bad');
        if (!Number.isInteger(studentNumber) || studentNumber < 1) element('newStudentNumber').focus();
        else if (!studentName) element('newStudentName').focus();
        else element('newStudentPin').focus();
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      setButtonBusy(button, true, 'Добавяне...');
      setMessage('studentFormMessage', '');
      const result = await window.dbService.addStudentToClass(
        classId,
        studentNumber,
        studentName,
        pinCode,
      );
      setButtonBusy(button, false);

      if (!isCurrentTeacher(revision, classId)) return;

      if (!result.ok) {
        setMessage('studentFormMessage', friendlyError(result, 'Ученикът не можа да се добави.'), 'bad');
        return;
      }

      form.reset();
      form.hidden = true;
      setMessage('studentFormMessage', 'Ученикът е добавен успешно.', 'good');
      await loadStudents();
      if (isCurrentTeacher(revision, classId) && panelState.profile.role === 'admin') await loadAdminOverview();
    });

    element('cancelChangeStudentPinBtn').addEventListener('click', closeStudentPinForm);
    element('changedStudentPin').addEventListener('input', event => {
      event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 4);
    });
    element('changeStudentPinForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!panelState.selectedClass || !panelState.pinStudentId) return;
      const button = event.currentTarget.querySelector('button[type="submit"]');
      if (button.disabled) return;
      const pinCode = element('changedStudentPin').value.trim();
      if (!/^\d{4}$/.test(pinCode)) {
        setMessage('changeStudentPinMessage', 'Въведете ПИН код от 4 цифри.', 'bad');
        element('changedStudentPin').focus();
        return;
      }
      const revision = panelState.authRevision;
      const classId = panelState.selectedClass.id;
      const studentId = panelState.pinStudentId;
      const request = ++panelState.pinChangeRequest;
      setButtonBusy(button, true, 'Запазване...');
      element('changedStudentPin').value = '';
      setMessage('changeStudentPinMessage', '');
      const result = await window.dbService.changeStudentPin(classId, studentId, pinCode);
      if (!isCurrentTeacher(revision, classId) || request !== panelState.pinChangeRequest) return;
      setButtonBusy(button, false);
      if (!result.ok) {
        setMessage('changeStudentPinMessage', friendlyError(result, 'ПИН кодът не можа да бъде сменен. Опитайте отново.'), 'bad');
        element('changedStudentPin').focus();
        return;
      }
      const student = panelState.students.find(item => item.id === studentId);
      closeStudentPinForm();
      setMessage('studentFormMessage', `ПИН кодът на ${student?.display_name || 'ученика'} е сменен.`, 'good');
    });

    element('classStudentRows').addEventListener('click', async event => {
      const pinButton = event.target.closest('[data-change-student-pin-id]');
      if (pinButton) {
        const student = panelState.students.find(item => item.id === pinButton.dataset.changeStudentPinId);
        if (!student || !panelState.profile || !panelState.selectedClass) return;
        closeStudentPinForm();
        panelState.pinStudentId = student.id;
        element('addStudentForm').hidden = true;
        element('newStudentPin').value = '';
        element('changeStudentPinName').textContent = student.display_name;
        element('changeStudentPinForm').hidden = false;
        setMessage('studentFormMessage', '');
        element('changedStudentPin').focus();
        return;
      }
      const button = event.target.closest('[data-delete-student-id]');
      if (!button) return;
      const student = panelState.students.find(item => item.id === button.dataset.deleteStudentId);
      if (!student || !window.confirm(`Сигурни ли сте, че искате да изтриете ученика ${student.display_name}?`)) return;
      if (panelState.pinStudentId === student.id) closeStudentPinForm();
      const revision = panelState.authRevision;
      const classId = panelState.selectedClass.id;

      setButtonBusy(button, true, 'Изтриване...');
      setMessage('studentFormMessage', '');
      const result = await window.dbService.deleteStudent(student.id);
      setButtonBusy(button, false);
      if (!isCurrentTeacher(revision, classId)) return;
      if (!result.ok) {
        setMessage('studentFormMessage', friendlyError(result, 'Ученикът не можа да бъде изтрит.'), 'bad');
        return;
      }

      setMessage('studentFormMessage', 'Ученикът е изтрит.', 'good');
      await loadStudents();
      if (isCurrentTeacher(revision, classId) && panelState.profile.role === 'admin') await loadAdminOverview();
    });

    element('deleteClassBtn').addEventListener('click', async () => {
      if (!panelState.selectedClass) return;
      if (!window.confirm('Сигурни ли сте, че искате да изтриете класа?')) return;
      const revision = panelState.authRevision;
      const classId = panelState.selectedClass.id;

      const button = element('deleteClassBtn');
      const deletedClassName = panelState.selectedClass.class_name;
      setButtonBusy(button, true, 'Изтриване...');
      setMessage('classFormMessage', '');
      const result = await window.dbService.deleteClass(classId);
      setButtonBusy(button, false);
      if (!isCurrentTeacher(revision, classId)) return;
      if (!result.ok) {
        setMessage('studentFormMessage', friendlyError(result, 'Класът не можа да бъде изтрит.'), 'bad');
        return;
      }

      panelState.selectedClass = null;
      setMessage('classFormMessage', `Класът ${deletedClassName} е изтрит.`, 'good');
      await loadClasses();
      if (isCurrentTeacher(revision)) await loadClassGameCounts();
      if (isCurrentTeacher(revision) && panelState.profile.role === 'admin') await loadAdminOverview();
    });

    element('loadOnlineJournalBtn').addEventListener('click', loadOnlineJournal);
    element('refreshClassGameCountsBtn').addEventListener('click', loadClassGameCounts);
  }

  function initTeacherPanel() {
    if (!window.authService || !window.dbService || !element('teacherAuthPanel')) return;
    bindAuthEvents();
    bindClassEvents();
    window.addEventListener('math:teacher-logout-start', invalidateAuthState);
    window.addEventListener('math:teacher-signed-out', showSignedOut);
    window.addEventListener('math:guest-access', showSignedOut);
    window.authService.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') {
        showSignedOut();
        return;
      }
      if (event === 'PASSWORD_RECOVERY') {
        showPasswordUpdateMode();
        return;
      }
      window.setTimeout(refreshAuthState, 0);
    });
    window.addEventListener('pagehide', clearAuthForms);
    window.addEventListener('pagehide', closeStudentPinForm);
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      clearAuthForms();
      void refreshAuthState();
    });
    void refreshAuthState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTeacherPanel, { once: true });
  } else {
    initTeacherPanel();
  }
})();
