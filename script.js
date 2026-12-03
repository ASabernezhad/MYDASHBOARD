(function(){
  'use strict';

  // ═══════════════════════════════════════════
  // ثابت‌ها
  // ═══════════════════════════════════════════
  const DEFAULT_LESSONS = [
    { id: 'hendese',  name: 'هندسه',         total: 671  },
    { id: 'amar',     name: 'آمار و احتمال', total: 1010 },
    { id: 'fizik',    name: 'فیزیک',         total: 1397 },
    { id: 'shimi',    name: 'شیمی',          total: 1864 },
    { id: 'hesaban',  name: 'حسابان',        total: 2211 }
  ];

  const PROJECTS_KEY = 'konkoor_projects_v2';
  const ACTIVE_PROJECT_KEY = 'konkoor_active_project_v2';
  const LOGS_KEY = 'konkoor_logs_v2';

  // ═══════════════════════════════════════════
  // State
  // ═══════════════════════════════════════════
  let state = { logs: [] };
  let currentCalJY = 1403;
  let currentCalJM = 1;
  let selectedDate = '';
  let newProjectLessons = [];
  let editingProjectId = null;

  // ═══════════════════════════════════════════
  // توابع تاریخ شمسی
  // ═══════════════════════════════════════════
  function jToG(jy, jm, jd) {
    let gy = (jy <= 979) ? 621 : 1600;
    jy -= (jy <= 979) ? 0 : 979;
    let days = (365 * jy) + (Math.floor(jy / 33) * 8) + Math.floor(((jy % 33) + 3) / 4) + 78 + jd +
               ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
    gy += 400 * Math.floor(days / 146097);
    days %= 146097;
    if (days > 36524) {
      gy += 100 * Math.floor(--days / 36524);
      days %= 36524;
      if (days >= 365) days++;
    }
    gy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      gy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    let gd = days + 1;
    const sal_a = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0) ? 29 : 28,
                   31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let gm;
    for (gm = 1; gm <= 12; gm++) {
      if (gd <= sal_a[gm]) break;
      gd -= sal_a[gm];
    }
    return new Date(gy, gm - 1, gd);
  }

  function gToJ(gy, gm, gd) {
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = (gy <= 1600) ? 0 : 979;
    gy -= (gy <= 1600) ? 621 : 1600;
    const gy2 = (gm > 2) ? (gy + 1) : gy;
    let days = (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
               Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    jy += Math.floor((days - 1) / 365);
    if (days > 365) days = (days - 1) % 365;
    const jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return { jy: jy, jm: jm, jd: jd };
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function toDateStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return toDateStr(new Date()); }
  function daysBetween(from, to) {
    const a = new Date(from); a.setHours(0, 0, 0, 0);
    const b = new Date(to); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
  }
  function faDigits(str) {
    return String(str).replace(/[0-9]/g, function(d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; });
  }
  function faToEn(str) {
    if (!str) return '';
    return String(str).replace(/[۰-۹]/g, function(d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); });
  }
  function fmtFa(n, dec) {
    dec = dec || 0;
    if (typeof n !== 'number' || !isFinite(n)) n = 0;
    try {
      return n.toLocaleString('fa-IR', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
        useGrouping: false
      });
    } catch (e) {
      return faDigits(n.toFixed(dec));
    }
  }
  function pctExact(done, total) { return total ? (done / total) * 100 : 0; }
  function pctLabel(done, total) { return fmtFa(pctExact(done, total), 2) + '٪'; }

  function getJalaliDayOfWeek(jy, jm, jd) {
    return (jToG(jy, jm, jd).getDay() + 1) % 7;
  }

  const MONTH_NAMES = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  const WEEKDAYS = ['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'];

  // ═══════════════════════════════════════════
  // Storage - پروژه‌ها
  // ═══════════════════════════════════════════
  function getProjects() {
    try {
      const raw = localStorage.getItem(PROJECTS_KEY);
      if (raw) {
        const projects = JSON.parse(raw);
        // مهاجرت: اگه پروژه‌ای درس نداره، درس پیش‌فرض بده
        let changed = false;
        projects.forEach(function(p) {
          if (!p.lessons || p.lessons.length === 0) {
            p.lessons = JSON.parse(JSON.stringify(DEFAULT_LESSONS));
            changed = true;
          }
        });
        if (changed) localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
        return projects;
      }
    } catch (e) {}

    const defaultProject = {
      id: 'p' + Date.now(),
      name: 'پایان یازدهم',
      jy: 1405, jm: 12, jd: 29,
      createdAt: Date.now(),
      lessons: JSON.parse(JSON.stringify(DEFAULT_LESSONS))
    };
    const list = [defaultProject];
    try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(list)); } catch (e) {}
    return list;
  }

  function saveProjects(projects) {
    try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); } catch (e) {}
  }

  function getActiveProjectId() {
    try {
      const id = localStorage.getItem(ACTIVE_PROJECT_KEY);
      if (id) return id;
    } catch (e) {}
    const projects = getProjects();
    if (projects.length > 0) {
      try { localStorage.setItem(ACTIVE_PROJECT_KEY, projects[0].id); } catch (e) {}
      return projects[0].id;
    }
    return null;
  }

  function setActiveProjectId(id) {
    try { localStorage.setItem(ACTIVE_PROJECT_KEY, id); } catch (e) {}
  }

  function getActiveProject() {
    const id = getActiveProjectId();
    const projects = getProjects();
    return projects.find(function(p) { return p.id === id; }) || projects[0];
  }

  function getActiveLessons() {
    const active = getActiveProject();
    if (active && active.lessons && active.lessons.length > 0) return active.lessons;
    return DEFAULT_LESSONS;
  }

  function getActiveGrandTotal() {
    return getActiveLessons().reduce(function(s, l) { return s + (Number(l.total) || 0); }, 0);
  }

  // ═══════════════════════════════════════════
  // Storage - لاگ‌ها
  // ═══════════════════════════════════════════
  function getAllLogs() {
    try {
      const raw = localStorage.getItem(LOGS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {};
  }

  function saveAllLogs(allLogs) {
    try { localStorage.setItem(LOGS_KEY, JSON.stringify(allLogs)); } catch (e) {}
  }

  function getProjectLogs(projectId) {
    return getAllLogs()[projectId] || [];
  }

  function saveProjectLogs(projectId, logs) {
    const allLogs = getAllLogs();
    allLogs[projectId] = logs;
    saveAllLogs(allLogs);
  }

  function loadStateForActiveProject() {
    const activeId = getActiveProjectId();
    state.logs = activeId ? getProjectLogs(activeId) : [];
  }

  function saveState() {
    const activeId = getActiveProjectId();
    if (activeId) saveProjectLogs(activeId, state.logs);
  }

  // ═══════════════════════════════════════════
  // محاسبات
  // ═══════════════════════════════════════════
  function donePerLesson() {
    const map = {};
    getActiveLessons().forEach(function(l) { map[l.id] = 0; });
    state.logs.forEach(function(lg) {
      if (map[lg.lessonId] !== undefined) map[lg.lessonId] += (Number(lg.done) || 0);
    });
    return map;
  }

  function remainingPerLesson() {
    const done = donePerLesson();
    const map = {};
    getActiveLessons().forEach(function(l) {
      map[l.id] = Math.max(0, l.total - done[l.id]);
    });
    return map;
  }

  function totalRemaining() {
    const r = remainingPerLesson();
    return getActiveLessons().reduce(function(s, l) { return s + r[l.id]; }, 0);
  }

  function totalDone() { return getActiveGrandTotal() - totalRemaining(); }

  function remainingDays() {
    const active = getActiveProject();
    if (!active) return 0;
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const end = jToG(active.jy, active.jm, active.jd); end.setHours(0, 0, 0, 0);
    return Math.max(0, daysBetween(from, end));
  }

  function perLessonDailyTarget() {
    const rem = remainingPerLesson();
    const days = Math.max(1, remainingDays());
    const map = {};
    getActiveLessons().forEach(function(l) { map[l.id] = Math.ceil(rem[l.id] / days); });
    return map;
  }

  function todayDoneByLesson() {
    const t = todayStr();
    const map = {};
    getActiveLessons().forEach(function(l) { map[l.id] = 0; });
    state.logs.filter(function(lg) { return lg.date === t; }).forEach(function(lg) {
      map[lg.lessonId] = (map[lg.lessonId] || 0) + (Number(lg.done) || 0);
    });
    return map;
  }

  function statusPerLesson() {
    const targets = perLessonDailyTarget();
    const today = todayDoneByLesson();
    const map = {};
    getActiveLessons().forEach(function(l) {
      const done = today[l.id], target = targets[l.id];
      map[l.id] = { target: target, done: done, diff: done - target };
    });
    return map;
  }

  // ═══════════════════════════════════════════
  // استریک
  // ═══════════════════════════════════════════
  function activeSet() { return new Set(state.logs.map(function(lg) { return lg.date; })); }

  function calcCurrentStreak() {
    const set = activeSet();
    const cur = new Date(); cur.setHours(0, 0, 0, 0);
    if (!set.has(toDateStr(cur))) cur.setDate(cur.getDate() - 1);
    let n = 0;
    while (set.has(toDateStr(cur))) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }

  // ═══════════════════════════════════════════
  // رندر — شمارش معکوس
  // ═══════════════════════════════════════════
function renderCountdown() {
  const active = getActiveProject();
  if (!active) return;
  const d = remainingDays();

  const bigEl = document.getElementById('cd-days');
  if (bigEl) bigEl.textContent = fmtFa(d);

  const lblEl = document.querySelector('.countdown .lbl');
  if (lblEl) {
    lblEl.textContent = 'روز تا ' + fmtFa(active.jd) + ' ' + MONTH_NAMES[active.jm - 1] + ' ' + faDigits(active.jy);
  }

  const infoEl = document.getElementById('cd-info');
  if (infoEl) {
    if (d === 0) {
      infoEl.textContent = '✅ پروژه «' + active.name + '» به پایان رسیده';
    } else {
      infoEl.textContent = '📅 ' + fmtFa(d) + ' روز باقی‌مانده تا «' + active.name + '»';
    }
  }

  // اگه تاریخ گذشته، رنگ کارت رو تغییر بده
  const countdownEl = document.querySelector('.countdown');
  if (countdownEl) {
    if (d === 0) {
      countdownEl.classList.add('finished');
    } else {
      countdownEl.classList.remove('finished');
    }
  }
}

  // ═══════════════════════════════════════════
  // رندر — آمار
  // ═══════════════════════════════════════════
  function renderStats() {
    const rem = totalRemaining();
    const d = remainingDays();
    const daily = d > 0 ? Math.ceil(rem / d) : rem;
    const doneTotal = totalDone();
    const grandTotal = getActiveGrandTotal();

    document.getElementById('stats').innerHTML =
      '<div class="stat"><div class="label">کل باقی‌مانده</div><div class="value blue">' + fmtFa(rem) + '</div></div>' +
      '<div class="stat"><div class="label">روز باقی‌مانده</div><div class="value">' + fmtFa(d) + '</div></div>' +
      '<div class="stat"><div class="label">هدف روزانه کل</div><div class="value yellow">' + fmtFa(daily) + '</div></div>' +
      '<div class="stat"><div class="label">پیشرفت دقیق</div><div class="value green">' + pctLabel(doneTotal, grandTotal) + '</div></div>';
  }

  // ═══════════════════════════════════════════
  // رندر — نمودار
  // ═══════════════════════════════════════════
  function renderChart() {
    const canvas = document.getElementById('progressChart');
    if (!canvas || typeof Chart === 'undefined') return;

    const done = donePerLesson();
    const lessons = getActiveLessons();
    const labels = lessons.map(function(l) { return l.name; });
    const dataDone = lessons.map(function(l) { return done[l.id]; });
    const dataRem = lessons.map(function(l) { return Math.max(0, l.total - done[l.id]); });

    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--txt').trim() || '#fff';

    if (window._chart) window._chart.destroy();
    window._chart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          { label: 'انجام‌شده', data: dataDone, backgroundColor: 'rgba(139,92,246,.75)', borderRadius: 8 },
          { label: 'باقی‌مانده', data: dataRem, backgroundColor: 'rgba(148,163,184,.35)', borderRadius: 8 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: textColor, font: { family: 'Pinar-VF, Vazirmatn, Tahoma', size: 13, weight: '700' } }
          },
          tooltip: {
            titleFont: { family: 'Pinar-VF, Vazirmatn, Tahoma', size: 13 },
            bodyFont: { family: 'Pinar-VF, Vazirmatn, Tahoma', size: 13 },
            callbacks: {
              label: function(context) {
                return context.dataset.label + ': ' + fmtFa(context.parsed.y);
              }
            }
          }
        },
        scales: {
          x: {
            stacked: true,
            ticks: { color: textColor, font: { family: 'Pinar-VF, Vazirmatn, Tahoma', size: 12, weight: '600' } }
          },
          y: {
            stacked: true,
            ticks: {
              color: textColor,
              font: { family: 'Pinar-VF, Vazirmatn, Tahoma', size: 12 },
              callback: function(value) { return fmtFa(value); }
            }
          }
        }
      }
    });
  }

  // ═══════════════════════════════════════════
  // رندر — کارت‌های درس
  // ═══════════════════════════════════════════
  function renderCards() {
    const rem = remainingPerLesson();
    const done = donePerLesson();
    const status = statusPerLesson();
    const lessons = getActiveLessons();

    document.getElementById('cards').innerHTML = lessons.map(function(l) {
      const pct = pctExact(done[l.id], l.total);
      const s = status[l.id];
      let cls = 'b', txt = 'روی برنامه';
      if (s.diff > 0) { cls = 'g'; txt = '+' + fmtFa(s.diff) + ' جلو'; }
      else if (s.diff < 0) { cls = 'r'; txt = fmtFa(s.diff) + ' عقب'; }

      return '<div class="card">' +
        '<div class="name">' + l.name + '</div>' +
        '<div class="rem">' + fmtFa(rem[l.id]) + ' باقی از ' + fmtFa(l.total) + '</div>' +
        '<div class="bar"><div class="bar-fill" style="width:' + Math.min(100, pct).toFixed(2) + '%"></div></div>' +
        '<div class="pct-tiny">' + pctLabel(done[l.id], l.total) + ' پیشرفت</div>' +
        '<div class="row"><span class="k">هدف امروز</span><span>' + fmtFa(s.target) + '</span></div>' +
        '<div class="row"><span class="k">امروز زدی</span><span>' + fmtFa(s.done) + '</span></div>' +
        '<div class="row"><span class="k">وضعیت</span><span class="pill ' + cls + '">' + txt + '</span></div>' +
      '</div>';
    }).join('');
  }

  // ═══════════════════════════════════════════
  // رندر — فرم
  // ═══════════════════════════════════════════
  function renderForm() {
    const sel = document.getElementById('f-lesson');
    const lessons = getActiveLessons();
    if (sel) {
      sel.innerHTML = lessons.map(function(l) {
        return '<option value="' + l.id + '">' + l.name + '</option>';
      }).join('');
    }
    const dateInput = document.getElementById('f-date');
    if (dateInput && !dateInput.value) {
      selectedDate = todayStr();
      const now = new Date();
      const jNow = gToJ(now.getFullYear(), now.getMonth() + 1, now.getDate());
      dateInput.value = fmtFa(jNow.jd) + ' ' + MONTH_NAMES[jNow.jm - 1] + ' ' + faDigits(jNow.jy);
    }
  }

  // ═══════════════════════════════════════════
  // رندر — لاگ‌ها
  // ═══════════════════════════════════════════
  function renderLogs() {
    const el = document.getElementById('logs');
    if (!el) return;
    if (state.logs.length === 0) {
      el.innerHTML = '<div style="color:#94a3b8; font-size:13px; text-align:center; padding:24px;">هنوز چیزی ثبت نکردی.</div>';
      return;
    }
    const lessons = getActiveLessons();
    const sorted = state.logs.slice().sort(function(a, b) {
      return (b.date || '').localeCompare(a.date || '') || (b.id - a.id);
    });
    el.innerHTML = sorted.map(function(lg) {
      const l = lessons.find(function(x) { return x.id === lg.lessonId; });
      const name = l ? l.name : lg.lessonId;
      return '<div class="log-item">' +
        '<div style="flex:1;">' +
          '<div><b>' + name + '</b> — ' + fmtFa(Number(lg.done) || 0) + ' تست</div>' +
          '<div class="meta">📅 ' + faDigits(lg.date) + '</div>' +
        '</div>' +
        '<button class="del" data-id="' + (Number(lg.id) || 0) + '">🗑️</button>' +
      '</div>';
    }).join('');

    el.querySelectorAll('.del').forEach(function(btn) {
      btn.addEventListener('click', function() {
        deleteLog(Number(btn.getAttribute('data-id')));
      });
    });
  }

  // ═══════════════════════════════════════════
  // رندر — تقویم
  // ═══════════════════════════════════════════
  function renderCalendar() {
    const el = document.getElementById('cal-title');
    const grid = document.getElementById('cal-grid');
    if (!el || !grid) return;

    const dailyTotals = {};
    state.logs.forEach(function(lg) {
      dailyTotals[lg.date] = (dailyTotals[lg.date] || 0) + (Number(lg.done) || 0);
    });

    const values = Object.values(dailyTotals);
    let maxVal = values.length > 0 ? Math.max.apply(null, values) : 0;
    if (maxVal === 0) maxVal = 1;

    function getLevel(count) {
      if (count === 0) return 0;
      const ratio = count / maxVal;
      if (ratio < 0.15) return 1;
      if (ratio < 0.4) return 2;
      if (ratio < 0.7) return 3;
      return 4;
    }

    el.textContent = MONTH_NAMES[currentCalJM - 1] + ' ' + fmtFa(currentCalJY);
    grid.innerHTML = '';

    const firstDayOfWeek = getJalaliDayOfWeek(currentCalJY, currentCalJM, 1);

    let daysInMonth = 31;
    if (currentCalJM >= 7 && currentCalJM <= 11) daysInMonth = 30;
    if (currentCalJM === 12) {
      const testG = jToG(currentCalJY, 12, 30);
      const backJ = gToJ(testG.getFullYear(), testG.getMonth() + 1, testG.getDate());
      daysInMonth = (backJ.jm === 12 && backJ.jd === 30) ? 30 : 29;
    }

    for (let i = 0; i < firstDayOfWeek; i++) {
      const empty = document.createElement('div');
      empty.className = 'cal-day empty';
      grid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      (function(dayNum) {
        const dayEl = document.createElement('div');
        dayEl.className = 'cal-day';
        dayEl.textContent = fmtFa(dayNum);

        const gDate = jToG(currentCalJY, currentCalJM, dayNum);
        const dateStr = toDateStr(gDate);

        const count = dailyTotals[dateStr] || 0;
        const level = getLevel(count);
        dayEl.classList.add('heat-' + level);

        if (dateStr === todayStr()) dayEl.classList.add('today');
        if (dateStr === selectedDate) dayEl.classList.add('selected');

        const faDate = faDigits(currentCalJY + '/' + currentCalJM + '/' + dayNum);
        const faCount = count > 0 ? fmtFa(count) + ' تست' : 'بدون فعالیت';
        dayEl.setAttribute('data-tooltip', faDate + ' — ' + faCount);

        dayEl.addEventListener('click', function(e) {
          e.stopPropagation();
          selectedDate = dateStr;

          const dateInput = document.getElementById('f-date');
          if (dateInput) {
            dateInput.value = fmtFa(dayNum) + ' ' + MONTH_NAMES[currentCalJM - 1] + ' ' + faDigits(currentCalJY);
          }

          document.querySelectorAll('.cal-day.selected').forEach(function(el) {
            el.classList.remove('selected');
          });
          dayEl.classList.add('selected');

          const isActive = dayEl.classList.contains('tooltip-active');
          document.querySelectorAll('.cal-day.tooltip-active').forEach(function(el) {
            el.classList.remove('tooltip-active');
          });
          if (!isActive) dayEl.classList.add('tooltip-active');
        });

        grid.appendChild(dayEl);
      })(d);
    }
  }

  // ═══════════════════════════════════════════
  // رندر — نوار پروژه
  // ═══════════════════════════════════════════
  function renderProjectBar() {
    const active = getActiveProject();
    if (!active) return;
    const nameEl = document.getElementById('currentGoalName');
    if (nameEl) nameEl.textContent = active.name;
  }

  // ═══════════════════════════════════════════
  // رندر — همه
  // ═══════════════════════════════════════════
  function renderAll() {
    try { renderCountdown(); } catch (e) { console.warn(e); }
    try { renderStats(); } catch (e) { console.warn(e); }
    try { renderChart(); } catch (e) { console.warn(e); }
    try { renderCalendar(); } catch (e) { console.warn(e); }
    try { renderCards(); } catch (e) { console.warn(e); }
    try { renderForm(); } catch (e) { console.warn(e); }
    try { renderLogs(); } catch (e) { console.warn(e); }
    try { renderProjectBar(); } catch (e) { console.warn(e); }

    try {
      const now = new Date();
      const jNow = gToJ(now.getFullYear(), now.getMonth() + 1, now.getDate());
      document.getElementById('todayLabel').textContent =
        WEEKDAYS[now.getDay()] + ' ' + fmtFa(jNow.jd) + ' ' + MONTH_NAMES[jNow.jm - 1] + ' ' + fmtFa(jNow.jy);
    } catch (e) {
      document.getElementById('todayLabel').textContent = faDigits(todayStr());
    }
    document.getElementById('streakBig').textContent = fmtFa(calcCurrentStreak());
  }

  // ═══════════════════════════════════════════
  // Toast
  // ═══════════════════════════════════════════
  function toast(msg, color) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.style.background = color || 'linear-gradient(135deg,#22c55e,#16a34a)';
    t.classList.add('show');
    setTimeout(function() { t.classList.remove('show'); }, 1800);
  }
  // ═══════════════════════════════════════════
  // افکت جشن (کانفتی + پیام) 🎉
  // ═══════════════════════════════════════════

  const CELEBRATION_MESSAGES = [
    '🎉 آفرین!',
    '🔥ترکوندی شیر!',
    '⭐️ عالی بود!',
    '💪 ادامه بده!',
      '💎 فوق‌العاده!',
    '🌟 داری می‌درخشی!',
    '🎯 دقیق زدی!',
    '⚡️ ادامه بده سلطان!',
    '🏆 قوی!',
  ];

  // ═══════════════════════════════════════════
  // افکت جشن (فقط وقتی هدف پر شد) 🎉
  // ═══════════════════════════════════════════

  function celebrate() {
    // ۱. کانفتی
    if (typeof confetti !== 'undefined') {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.7 },
        colors: ['#8b5cf6', '#6366f1', '#22d3ee', '#22c55e', '#eab308', '#ef4444', '#f472b6']
      });
      
      setTimeout(function() {
        confetti({
          particleCount: 50,
          angle: 60,
          spread: 55,
          origin: { x: 0, y: 0.7 },
          colors: ['#8b5cf6', '#22d3ee', '#eab308']
        });
        confetti({
          particleCount: 50,
          angle: 120,
          spread: 55,
          origin: { x: 1, y: 0.7 },
          colors: ['#22c55e', '#ef4444', '#f472b6']
        });
      }, 200);
    }
    
    // ۲. پیام تشویقی
    const msg = '🎯 آفرین! هدف امروز رو زدی!';
    const popup = document.createElement('div');
    popup.className = 'celebration-popup';
    popup.textContent = msg;
    document.body.appendChild(popup);
    
    setTimeout(function() { popup.classList.add('show'); }, 50);
    
    setTimeout(function() {
      popup.classList.remove('show');
      popup.classList.add('hide');
      setTimeout(function() { popup.remove(); }, 400);
    }, 2000);
  }
    
  // ═══════════════════════════════════════════
  // اکشن‌ها — تست
  // ═══════════════════════════════════════════
  function addLog() {
    const sel = document.getElementById('f-lesson');
    const inp = document.getElementById('f-done');
    if (!sel || !inp) return;

    const lessonId = sel.value;
    const done = parseInt(inp.value, 10);

    if (!lessonId || !isFinite(done) || done <= 0) {
      toast('تعداد تست باید بیشتر از صفر باشه', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }

    state.logs.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      date: selectedDate || todayStr(),
      lessonId: lessonId,
      done: done
    });
    saveState();
    inp.value = '';
    renderAll();
    toast('✅ ثبت شد');

    const todayDone = todayDoneByLesson();
    const targets = perLessonDailyTarget();
    const doneToday = todayDone[lessonId] || 0;
    const target = targets[lessonId] || 0;

    if (target > 0 && doneToday >= target) {
      celebrate();
    }
  }

  function deleteLog(id) {
    if (!confirm('این گزارش حذف بشه؟')) return;
    state.logs = state.logs.filter(function(lg) { return Number(lg.id) !== Number(id); });
    saveState();
    renderAll();
    toast('🗑️ حذف شد', 'linear-gradient(135deg,#ef4444,#b91c1c)');
  }

  function exportCSV() {
    if (state.logs.length === 0) {
      toast('تست‌ها خالی است', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }
    let csv = '\uFEFF';
    csv += 'ردیف,تاریخ,درس,تعداد تست\n';
    const lessons = getActiveLessons();
    const sorted = state.logs.slice().sort(function(a, b) { return (a.date || '').localeCompare(b.date || ''); });
    sorted.forEach(function(lg, index) {
      const l = lessons.find(function(x) { return x.id === lg.lessonId; });
      const name = l ? l.name : lg.lessonId;
      csv += (index + 1) + ',' + lg.date + ',' + name + ',' + lg.done + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tests_backup_' + todayStr() + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('📥 فایل دانلود شد');
  }

  function importCSV(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      const lines = e.target.result.split('\n').slice(1).filter(Boolean);
      let count = 0;
      const lessons = getActiveLessons();
      lines.forEach(function(line) {
        const parts = line.split(',');
        if (parts.length >= 4) {
          const lesson = lessons.find(function(l) { return l.name === parts[2].trim(); });
          if (lesson) {
            state.logs.push({
              id: Date.now() + count,
              date: parts[1].trim(),
              lessonId: lesson.id,
              done: parseInt(parts[3]) || 0
            });
            count++;
          }
        }
      });
      saveState();
      renderAll();
      toast('✅ ' + faDigits(count) + ' ردیف وارد شد');
    };
    reader.readAsText(file);
  }

  // ═══════════════════════════════════════════
  // مودال‌ها — پروژه‌ها
  // ═══════════════════════════════════════════
  function openProjectsModal() {
    const projects = getProjects();
    const activeId = getActiveProjectId();
    const allLogs = getAllLogs();
    const listEl = document.getElementById('projectsList');
    if (!listEl) return;

    listEl.innerHTML = projects.map(function(p) {
      const logs = allLogs[p.id] || [];
      const totalDone = logs.reduce(function(s, lg) { return s + (Number(lg.done) || 0); }, 0);
      const isActive = p.id === activeId;

      return '<div class="project-item ' + (isActive ? 'active' : '') + '" data-id="' + p.id + '">' +
        '<div class="project-item-info">' +
          '<div class="project-item-name">' + p.name + '</div>' +
          '<div class="project-item-meta">📅 تا ' + fmtFa(p.jd) + ' ' + MONTH_NAMES[p.jm - 1] + ' ' + faDigits(p.jy) + '</div>' +
          '<div class="project-item-stats">📊 ' + fmtFa(totalDone) + ' تست</div>' +
        '</div>' +
        '<div class="project-item-actions">' +
          '<button class="project-item-edit" data-edit="' + p.id + '">✏️</button>' +
          '<button class="project-item-delete" data-del="' + p.id + '">🗑️</button>' +
        '</div>' +
      '</div>';
    }).join('');

    listEl.querySelectorAll('.project-item').forEach(function(el) {
      el.addEventListener('click', function(e) {
        if (e.target.closest('.project-item-delete')) return;
        switchProject(el.getAttribute('data-id'));
      });
    });

    listEl.querySelectorAll('.project-item-delete').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        deleteProject(btn.getAttribute('data-del'));
      });
    });
        listEl.querySelectorAll('.project-item-edit').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        const id = btn.getAttribute('data-edit');
        closeProjectsModal();
        openNewProjectModal(id);
      });
    });

    document.getElementById('projectsModal').style.display = 'flex';
  }

  function closeProjectsModal() {
    document.getElementById('projectsModal').style.display = 'none';
  }

  function switchProject(id) {
    setActiveProjectId(id);
    loadStateForActiveProject();
    closeProjectsModal();
    renderAll();
    toast('📁 پروژه: ' + getActiveProject().name);
  }

  function deleteProject(id) {
    let projects = getProjects();
    const project = projects.find(function(p) { return p.id === id; });
    if (!project) return;

    if (projects.length === 1) {
      toast('❌ نمی‌تونی آخرین پروژه رو حذف کنی', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }

    if (!confirm('پروژه «' + project.name + '» و همه‌ی تست‌هاش حذف بشن؟')) return;

    projects = projects.filter(function(p) { return p.id !== id; });
    saveProjects(projects);

    const allLogs = getAllLogs();
    delete allLogs[id];
    saveAllLogs(allLogs);

    if (getActiveProjectId() === id) {
      setActiveProjectId(projects[0].id);
      loadStateForActiveProject();
    }

    openProjectsModal();
    renderAll();
    toast('🗑️ پروژه حذف شد', 'linear-gradient(135deg,#ef4444,#b91c1c)');
  }

  // ═══════════════════════════════════════════
  // مودال — پروژه جدید
  // ═══════════════════════════════════════════
  function renderNewProjectLessons() {
    const container = document.getElementById('projectLessons');
    if (!container) return;

    if (newProjectLessons.length === 0) {
      container.innerHTML = '<div style="text-align:center; color:var(--muted); font-size:12px; padding:10px;">هنوز درسی اضافه نشده</div>';
      return;
    }

    container.innerHTML = newProjectLessons.map(function(l, i) {
      return '<div class="lesson-row-item">' +
        '<input type="text" class="lesson-name" placeholder="اسم درس" value="' + (l.name || '') + '" data-idx="' + i + '" data-field="name">' +
        '<input type="text" class="lesson-total" inputmode="numeric" placeholder="تعداد تست" value="' + (l.total ? faDigits(l.total) : '') + '" data-idx="' + i + '" data-field="total">' +
        '<button type="button" class="lesson-remove-btn" data-idx="' + i + '">✕</button>' +
      '</div>';
    }).join('');

    container.querySelectorAll('input').forEach(function(inp) {
      inp.addEventListener('input', function() {
        const idx = parseInt(inp.getAttribute('data-idx'));
        const field = inp.getAttribute('data-field');
        if (field === 'total') {
          newProjectLessons[idx].total = parseInt(faToEn(inp.value)) || 0;
        } else {
          newProjectLessons[idx].name = inp.value;
        }
      });
    });

    container.querySelectorAll('.lesson-remove-btn').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        const idx = parseInt(btn.getAttribute('data-idx'));
        newProjectLessons.splice(idx, 1);
        renderNewProjectLessons();
      });
    });
  }

  function addNewProjectLesson() {
    newProjectLessons.push({
      id: 'l' + Date.now() + Math.floor(Math.random() * 1000),
      name: '',
      total: 0
    });
    renderNewProjectLessons();
  }

  function openNewProjectModal(projectId) {
    // اگه projectId داره، حالت ویرایشه
    editingProjectId = projectId || null;
    
    const titleEl = document.getElementById('newProjectTitle');
    const btnEl = document.getElementById('newProjectCreateBtn');
    
    if (editingProjectId) {
      // حالت ویرایش
      const project = getProjects().find(function(p) { return p.id === editingProjectId; });
      if (!project) return;
      
      titleEl.textContent = '✏️ ویرایش پروژه';
      btnEl.textContent = '💾 ذخیره تغییرات';
      
      document.getElementById('newProjectName').value = project.name;
      document.getElementById('newProjectDay').value = faDigits(project.jd);
      document.getElementById('newProjectMonth').value = project.jm;
      document.getElementById('newProjectYear').value = faDigits(project.jy);
      
      newProjectLessons = project.lessons.map(function(l) {
        return { id: l.id, name: l.name, total: l.total };
      });
    } else {
      // حالت پروژه جدید
      titleEl.textContent = '➕ پروژه جدید';
      btnEl.textContent = '🚀 ساخت پروژه';
      
      document.getElementById('newProjectName').value = '';
      document.getElementById('newProjectDay').value = '۲۹';
      document.getElementById('newProjectMonth').value = '12';
      document.getElementById('newProjectYear').value = '۱۴۰۵';
      
      newProjectLessons = [
        { id: 'l' + Date.now() + '1', name: 'ریاضی', total: 1000 },
        { id: 'l' + Date.now() + '2', name: 'فیزیک', total: 1000 },
        { id: 'l' + Date.now() + '3', name: 'شیمی', total: 1000 }
      ];
    }
    
    renderNewProjectLessons();
    document.getElementById('newProjectModal').style.display = 'flex';
  }

  function closeNewProjectModal() {
    document.getElementById('newProjectModal').style.display = 'none';
  }

  function createNewProject() {
    const name = document.getElementById('newProjectName').value.trim();
    const day = parseInt(faToEn(document.getElementById('newProjectDay').value));
    const month = parseInt(document.getElementById('newProjectMonth').value);
    const year = parseInt(faToEn(document.getElementById('newProjectYear').value));

    if (!name) {
      toast('اسم پروژه رو وارد کن', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }
    if (!day || day < 1 || day > 31) {
      toast('روز معتبر نیست', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }
    if (!year || year < 1400 || year > 1420) {
      toast('سال معتبر نیست', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }

    const validLessons = newProjectLessons.filter(function(l) {
      return l.name && l.name.trim() && l.total > 0;
    });

    if (validLessons.length === 0) {
      toast('حداقل یه درس با تعداد تست وارد کن', 'linear-gradient(135deg,#ef4444,#b91c1c)');
      return;
    }

    if (editingProjectId) {
      // حالت ویرایش
      const projects = getProjects();
      const idx = projects.findIndex(function(p) { return p.id === editingProjectId; });
      if (idx === -1) return;

      projects[idx].name = name;
      projects[idx].jy = year;
      projects[idx].jm = month;
      projects[idx].jd = day;
      projects[idx].lessons = validLessons.map(function(l) {
        return { id: l.id, name: l.name.trim(), total: l.total };
      });

      saveProjects(projects);
      editingProjectId = null;

      closeNewProjectModal();
      closeProjectsModal();
      renderAll();
      toast('✅ پروژه ویرایش شد');
    } else {
      // حالت پروژه جدید
      const newProject = {
        id: 'p' + Date.now(),
        name: name,
        jy: year,
        jm: month,
        jd: day,
        createdAt: Date.now(),
        lessons: validLessons.map(function(l) {
          return { id: l.id, name: l.name.trim(), total: l.total };
        })
      };

      const projects = getProjects();
      projects.push(newProject);
      saveProjects(projects);
      setActiveProjectId(newProject.id);
      loadStateForActiveProject();

      closeNewProjectModal();
      closeProjectsModal();
      renderAll();
      toast('🚀 پروژه «' + name + '» ساخته شد');
    }
  }

  // ═══════════════════════════════════════════
  // Init
  // ═══════════════════════════════════════════
  function init() {
    const now = new Date();
    const nowJ = gToJ(now.getFullYear(), now.getMonth() + 1, now.getDate());
    currentCalJY = nowJ.jy;
    currentCalJM = nowJ.jm;
    selectedDate = todayStr();

    loadStateForActiveProject();

    // دکمه‌های اصلی
    document.getElementById('btn-add').addEventListener('click', addLog);
    document.getElementById('btn-export').addEventListener('click', exportCSV);

    const importInput = document.getElementById('f-import');
    if (importInput) {
      importInput.addEventListener('change', function(e) {
        if (e.target.files[0]) importCSV(e.target.files[0]);
      });
    }

    // تقویم
    document.getElementById('cal-prev').addEventListener('click', function() {
      currentCalJM--;
      if (currentCalJM < 1) { currentCalJM = 12; currentCalJY--; }
      renderCalendar();
    });

    document.getElementById('cal-next').addEventListener('click', function() {
      currentCalJM++;
      if (currentCalJM > 12) { currentCalJM = 1; currentCalJY++; }
      renderCalendar();
    });

    // Enter در فرم
    const inp = document.getElementById('f-done');
    if (inp) inp.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') addLog();
    });

    // بستن تولتیپ
    document.addEventListener('click', function(e) {
      if (!e.target.closest('.cal-day')) {
        document.querySelectorAll('.cal-day.tooltip-active').forEach(function(el) {
          el.classList.remove('tooltip-active');
        });
      }
    });

    // پروژه‌ها
    document.getElementById('btnSwitchGoal').addEventListener('click', openProjectsModal);
    document.getElementById('btnAddGoal').addEventListener('click', openNewProjectModal);
    document.getElementById('projectsModalClose').addEventListener('click', closeProjectsModal);
    document.getElementById('projectsModal').addEventListener('click', function(e) {
      if (e.target.id === 'projectsModal') closeProjectsModal();
    });
    document.getElementById('projectsAddBtn').addEventListener('click', function() {
      closeProjectsModal();
      openNewProjectModal();
    });

    // مودال پروژه جدید
    document.getElementById('newProjectClose').addEventListener('click', closeNewProjectModal);
    document.getElementById('newProjectModal').addEventListener('click', function(e) {
      if (e.target.id === 'newProjectModal') closeNewProjectModal();
    });
    document.getElementById('newProjectCreateBtn').addEventListener('click', createNewProject);
    document.getElementById('addLessonBtn').addEventListener('click', addNewProjectLesson);

    // پیشنهادها
    document.querySelectorAll('.goal-preset').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.getElementById('newProjectName').value = btn.getAttribute('data-name');
        document.getElementById('newProjectDay').value = faDigits(btn.getAttribute('data-jd'));
        document.getElementById('newProjectMonth').value = btn.getAttribute('data-jm');
        document.getElementById('newProjectYear').value = faDigits(btn.getAttribute('data-jy'));
      });
    });

    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();