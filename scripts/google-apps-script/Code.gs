/**
 * Forge <-> Google Sheets Sync Web App
 *
 * Cole este arquivo em: Extensões -> Apps Script na sua planilha
 * "Planejamento de Treino e Nutrição — Aelton".
 *
 * 1. Rode `setupSyncToken()` uma vez (ou defina FORGE_SYNC_TOKEN em
 *    Configurações do Projeto -> Propriedades do Script).
 * 2. Implante como App da Web (Executar como: Você | Quem pode acessar: Qualquer pessoa).
 * 3. Cole a URL e o token em Forge -> Ajustes -> Sincronização Google Sheets.
 */

var PROP_TOKEN_KEY = 'FORGE_SYNC_TOKEN';

function setupSyncToken() {
  var props = PropertiesService.getScriptProperties();
  var existing = props.getProperty(PROP_TOKEN_KEY);
  if (!existing) {
    // Troque este valor se quiser definir um token personalizado
    var generated = Utilities.getUuid();
    props.setProperty(PROP_TOKEN_KEY, generated);
    Logger.log('FORGE_SYNC_TOKEN criado: ' + generated);
  } else {
    Logger.log('FORGE_SYNC_TOKEN atual: ' + existing);
  }
}

function validateToken_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty(PROP_TOKEN_KEY);
  if (!expected) {
    return {
      ok: false,
      error: 'FORGE_SYNC_TOKEN não configurado nas Propriedades do Script.',
    };
  }
  if (!token || String(token).trim() !== String(expected).trim()) {
    return { ok: false, error: 'Token de sincronização inválido.' };
  }
  return { ok: true };
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var auth = validateToken_(params.token);
    if (!auth.ok) {
      return jsonResponse_(auth);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var weekContext = detectCurrentWeekContext_(ss);
    var workouts = parseTreinoSemanal_(ss, weekContext);
    var diet = parseDietaEMacros_(ss);
    var controlPanel = parseResumoEMetas_(ss, weekContext);

    return jsonResponse_({
      ok: true,
      version: 1,
      fetchedAt: new Date().toISOString(),
      cycleStartDate: weekContext.cycleStartDate,
      currentWeek: weekContext.currentWeek,
      currentPhase: weekContext.currentPhase,
      workouts: workouts,
      dietGoals: diet.dietGoals,
      mealTemplates: diet.mealTemplates,
      controlPanel: controlPanel,
      warnings: diet.warnings.concat(weekContext.warnings),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!raw) {
      return jsonResponse_({ ok: false, error: 'Corpo da requisição vazio.' });
    }

    var payload = JSON.parse(raw);
    var auth = validateToken_(payload.token);
    if (!auth.ok) {
      return jsonResponse_(auth);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var weekContext = detectCurrentWeekContext_(ss);

    updateDiarioDeCargas_(ss, payload.weeklyLoadSummary || [], weekContext);
    updateAcompanhamento_(ss, payload.weeklyAdherenceSummary || [], weekContext);

    writeMirrorTab_(
      ss,
      'Forge_Treinos_Log',
      [
        'Data',
        'Concluído em',
        'Sessão ID',
        'Treino',
        'Status',
        'Exercício',
        'Série #',
        'Carga (kg)',
        'Reps / Seg',
      ],
      (payload.workoutLogRows || []).map(function (r) {
        return [
          r.date || '',
          r.completedAt || '',
          r.sessionId || '',
          r.sessionName || '',
          r.sessionStatus || '',
          r.exerciseName || '',
          r.setIndex || '',
          r.loadKg !== undefined ? r.loadKg : '',
          r.repsOrSec !== undefined ? r.repsOrSec : '',
        ];
      }),
    );

    writeMirrorTab_(
      ss,
      'Forge_Dieta_Log',
      [
        'Data',
        'Registrado em',
        'Refeição',
        'Horário',
        'Kcal',
        'Proteína (g)',
        'Carbo (g)',
        'Gordura (g)',
        'Água do dia (ml)',
      ],
      (payload.dietLogRows || []).map(function (r) {
        return [
          r.date || '',
          r.consumedAt || '',
          r.mealName || '',
          r.scheduledTime || '',
          r.kcal !== undefined ? r.kcal : '',
          r.proteinG !== undefined ? r.proteinG : '',
          r.carbsG !== undefined ? r.carbsG : '',
          r.fatG !== undefined ? r.fatG : '',
          r.dayWaterMl !== undefined ? r.dayWaterMl : '',
        ];
      }),
    );

    writeEstadoAtualTab_(ss, payload.data || {}, payload.pushedAt || '');

    return jsonResponse_({
      ok: true,
      pushedAt: new Date().toISOString(),
      currentWeek: weekContext.currentWeek,
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (_e) {
      // ignore
    }
  }
}

// ---------- Helpers de normalização e parsing ----------

function normExact_(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normBase_(text) {
  var stripped = String(text || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ');
  var res = normExact_(stripped);
  return res || normExact_(text);
}

function toNumberPtBr_(val) {
  if (typeof val === 'number') return val;
  var s = String(val || '').trim();
  if (!s) return NaN;
  s = s.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  return parseFloat(s);
}

function parseRestSeconds_(raw) {
  var s = normExact_(raw);
  if (!s) return undefined;
  var minMatch = s.match(/(\d+(?:[.,]\d+)?)\s*min/);
  if (minMatch) {
    var mins = parseFloat(minMatch[1].replace(',', '.'));
    return Math.round(mins * 60);
  }
  var secMatch = s.match(/(\d+)/);
  if (secMatch) {
    return parseInt(secMatch[1], 10);
  }
  return undefined;
}

function parseSetsNumber_(raw) {
  var n = toNumberPtBr_(raw);
  if (!isNaN(n) && n >= 1) return Math.round(n);
  return 3;
}

function formatDateYmd_(dateObj) {
  return Utilities.formatDate(
    dateObj,
    Session.getScriptTimeZone() || 'America/Sao_Paulo',
    'yyyy-MM-dd',
  );
}

function parseSheetDate_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val;
  }
  var s = String(val || '').trim();
  var br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) {
    return new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
  }
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  return null;
}

function detectCurrentWeekContext_(ss) {
  var sheet = ss.getSheetByName('Acompanhamento');
  var warnings = [];
  if (!sheet) {
    return {
      currentWeek: 1,
      currentPhase: 'Adaptação',
      cycleStartDate: undefined,
      weeks: [],
      warnings: ['Aba Acompanhamento não encontrada; usando Semana 1.'],
    };
  }

  var values = sheet.getDataRange().getValues();
  var headerRowIdx = -1;
  var colSemana = -1;
  var colFase = -1;
  var colInicio = -1;
  var colDieta = -1;
  var colTreino = -1;

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    for (var c = 0; c < row.length; c++) {
      var h = normExact_(row[c]);
      if (h === 'semana') colSemana = c;
      if (h === 'fase') colFase = c;
      if (h === 'inicio') colInicio = c;
      if (h.indexOf('dieta') === 0) colDieta = c;
      if (h.indexOf('treino') === 0) colTreino = c;
    }
    if (colSemana !== -1 && colInicio !== -1) {
      headerRowIdx = r;
      break;
    }
    colSemana = -1;
    colFase = -1;
    colInicio = -1;
    colDieta = -1;
    colTreino = -1;
  }

  var weeks = [];
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var currentWeek = 1;
  var currentPhase = 'Adaptação';
  var cycleStartDate;

  if (headerRowIdx !== -1) {
    for (var r2 = headerRowIdx + 1; r2 < values.length; r2++) {
      var row2 = values[r2];
      var semLabel = normExact_(row2[colSemana]);
      if (!semLabel) continue;
      if (semLabel.indexOf('resumo') !== -1) break;
      var m = semLabel.match(/^sem\s*(\d+)$/);
      if (!m) continue;
      var weekNum = parseInt(m[1], 10);
      var startDate = parseSheetDate_(row2[colInicio]);
      var startYmd = startDate ? formatDateYmd_(startDate) : undefined;
      if (weekNum === 1 && startYmd) {
        cycleStartDate = startYmd;
      }
      var phase = colFase !== -1 ? String(row2[colFase] || '').trim() : '';
      weeks.push({
        weekNum: weekNum,
        rowIdx1Based: r2 + 1,
        startDate: startDate,
        startYmd: startYmd,
        phase: phase,
      });

      if (startDate && startDate.getTime() <= today.getTime()) {
        currentWeek = weekNum;
        currentPhase = phase || currentPhase;
      }
    }
  }

  return {
    currentWeek: currentWeek,
    currentPhase: currentPhase,
    cycleStartDate: cycleStartDate,
    weeks: weeks,
    colDieta: colDieta,
    colTreino: colTreino,
    warnings: warnings,
  };
}

function parseTreinoSemanal_(ss, weekContext) {
  var sheet = ss.getSheetByName('Treino Semanal');
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();

  var useAdaptationSets =
    weekContext.currentWeek <= 2 ||
    normExact_(weekContext.currentPhase).indexOf('deload') !== -1;

  var workouts = [];
  var currentWorkout = null;
  var activeHeaders = null;

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var col0 = String(row[0] || '').trim();
    var col1 = String(row[1] || '').trim();

    // Ignorar tabela de volume semanal no final da aba
    if (normExact_(col0).indexOf('volume semanal') !== -1) {
      break;
    }

    // Cabeçalho de bloco de treino (ex: "LOWER A — Terça (Foco Quadríceps + Core)")
    if (
      col0 &&
      !col1 &&
      col0.indexOf('—') !== -1 &&
      normExact_(col0).indexOf('total de series') === -1
    ) {
      if (currentWorkout && currentWorkout.items.length > 0) {
        workouts.push(currentWorkout);
      }
      var cleanName = col0.split('—')[0].trim();
      cleanName = cleanName
        .toLowerCase()
        .replace(/\b\w/g, function (ch) {
          return ch.toUpperCase();
        });
      currentWorkout = {
        name: cleanName,
        items: [],
      };
      activeHeaders = null;
      continue;
    }

    // Linha de cabeçalho de tabela (# | Exercício | ...)
    if (col0 === '#' && normExact_(col1).indexOf('exercicio') !== -1) {
      activeHeaders = row.map(function (h) {
        return String(h || '').trim();
      });
      continue;
    }

    if (!currentWorkout || !activeHeaders) continue;

    // Fim do bloco atual
    if (!col0 || normExact_(col0).indexOf('total de series') !== -1) {
      continue;
    }

    // Linha de exercício (col0 é número)
    if (!/^\d+$/.test(col0) || !col1) {
      continue;
    }

    var item = {
      name: col1,
      targetSets: 3,
      extraFields: {},
    };

    var setsS12 = null;
    var setsS312 = null;

    for (var c = 2; c < activeHeaders.length; c++) {
      var headerRaw = activeHeaders[c];
      if (!headerRaw) continue;
      var headerNorm = normExact_(headerRaw);
      var cellVal = String(row[c] || '').trim();
      if (!cellVal) continue;

      if (headerNorm.indexOf('grupo') !== -1) {
        item.muscleGroupRaw = cellVal;
      } else if (headerNorm.indexOf('series (s1') !== -1) {
        setsS12 = parseSetsNumber_(cellVal);
      } else if (headerNorm.indexOf('series (s3') !== -1) {
        setsS312 = parseSetsNumber_(cellVal);
      } else if (headerNorm === 'series' || headerNorm.indexOf('series') === 0) {
        item.targetSets = parseSetsNumber_(cellVal);
      } else if (headerNorm.indexOf('faixa') !== -1 || headerNorm.indexOf('reps') !== -1) {
        item.targetRepRange = cellVal;
      } else if (headerNorm.indexOf('descanso') !== -1) {
        item.restSec = parseRestSeconds_(cellVal);
      } else if (headerNorm.indexOf('rir') !== -1) {
        item.targetRir = cellVal;
      } else if (headerNorm.indexOf('cadencia') !== -1 || headerNorm.indexOf('tempo') !== -1) {
        item.tempo = cellVal;
      } else if (headerNorm.indexOf('tecnica') !== -1) {
        item.techniqueRaw = cellVal;
      } else if (headerNorm.indexOf('equip') !== -1) {
        item.equipmentRaw = cellVal;
      } else if (headerNorm.indexOf('orienta') !== -1 || headerNorm.indexOf('execu') !== -1) {
        item.executionNotes = cellVal;
      } else if (headerNorm.indexOf('nota') !== -1 || headerNorm.indexOf('obs') !== -1) {
        item.notes = cellVal;
      } else {
        // Coluna nova criada pela IA!
        item.extraFields[headerRaw] = cellVal;
      }
    }

    if (useAdaptationSets && setsS12 !== null) {
      item.targetSets = setsS12;
    } else if (setsS312 !== null) {
      item.targetSets = setsS312;
    } else if (setsS12 !== null) {
      item.targetSets = setsS12;
    }

    if (Object.keys(item.extraFields).length === 0) {
      delete item.extraFields;
    }

    currentWorkout.items.push(item);
  }

  if (currentWorkout && currentWorkout.items.length > 0) {
    workouts.push(currentWorkout);
  }

  return workouts;
}

function parseDietaEMacros_(ss) {
  var sheet = ss.getSheetByName('Dieta & Macros');
  var warnings = [];
  if (!sheet) {
    return {
      dietGoals: null,
      mealTemplates: [],
      warnings: ['Aba Dieta & Macros não encontrada.'],
    };
  }

  var values = sheet.getDataRange().getValues();
  var dietGoals = {
    kcalTarget: 2050,
    proteinTargetG: 160,
    carbsTargetG: 220,
    fatTargetG: 58,
    waterTargetMl: 3000,
    extraFields: {},
  };

  // 1. Ler tabela de Metas Diárias por palavras-chave
  var inGoals = false;
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var c0 = normExact_(row[0]);
    if (c0 === 'indicador') {
      inGoals = true;
      continue;
    }
    if (inGoals) {
      if (!c0) {
        inGoals = false;
        continue;
      }
      var targetVal = toNumberPtBr_(row[1]);
      if (c0.indexOf('caloria') !== -1 && !isNaN(targetVal)) {
        dietGoals.kcalTarget = Math.round(targetVal);
      } else if (c0.indexOf('proteina') !== -1 && !isNaN(targetVal)) {
        dietGoals.proteinTargetG = Math.round(targetVal);
      } else if (c0.indexOf('carboidrato') !== -1 && !isNaN(targetVal)) {
        dietGoals.carbsTargetG = Math.round(targetVal);
      } else if (c0.indexOf('gordura') !== -1 && !isNaN(targetVal)) {
        dietGoals.fatTargetG = Math.round(targetVal);
      }

      // Capturar meta de água de texto como "Água: 3,0 L/dia"
      for (var c = 0; c < row.length; c++) {
        var txt = String(row[c] || '');
        var waterMatch = txt.match(/[Ááa]gua:\s*(\d+(?:[.,]\d+)?)\s*([lL]|ml)/i);
        if (waterMatch) {
          var num = parseFloat(waterMatch[1].replace(',', '.'));
          if (!isNaN(num)) {
            dietGoals.waterTargetMl =
              waterMatch[2].toLowerCase() === 'l'
                ? Math.round(num * 1000)
                : Math.round(num);
          }
        }
      }
    }
  }

  if (Object.keys(dietGoals.extraFields).length === 0) {
    delete dietGoals.extraFields;
  }

  // 2. Ler Cardápio Base Diário (linhas "Subtotal — ...")
  var mealTemplates = [];
  var mealHeaders = null;
  var colProt = -1;
  var colCarb = -1;
  var colFat = -1;
  var colKcal = -1;
  var extraColIndices = [];

  for (var r2 = 0; r2 < values.length; r2++) {
    var row2 = values[r2];
    var firstCell = String(row2[0] || '').trim();
    var firstNorm = normExact_(firstCell);

    if (firstNorm.indexOf('refeicao') === 0) {
      mealHeaders = row2.map(function (h) {
        return String(h || '').trim();
      });
      for (var ch = 0; ch < mealHeaders.length; ch++) {
        var hn = normExact_(mealHeaders[ch]);
        if (hn.indexOf('proteina') !== -1) colProt = ch;
        else if (hn.indexOf('carbo') !== -1) colCarb = ch;
        else if (hn.indexOf('gordura') !== -1) colFat = ch;
        else if (hn.indexOf('caloria') !== -1 || hn.indexOf('kcal') !== -1) colKcal = ch;
        else if (
          ch >= 3 &&
          hn &&
          hn.indexOf('observa') === -1
        ) {
          extraColIndices.push({ idx: ch, label: mealHeaders[ch] });
        }
      }
      continue;
    }

    if (!mealHeaders) continue;
    if (firstNorm.indexOf('tabela de substituicoes') !== -1) break;

    if (firstNorm.indexOf('subtotal') === 0) {
      // Ex: "Subtotal — 1. Café da Manhã (07:30)"
      var cleanMeal = firstCell.replace(/^Subtotal\s*[—-]\s*/i, '').trim();
      cleanMeal = cleanMeal.replace(/^\d+\.\s*/, '').trim();
      var timeMatch = cleanMeal.match(/\((\d{1,2}:\d{2})[^)]*\)/);
      var scheduledTime = timeMatch ? timeMatch[1] : undefined;
      var mealName = cleanMeal.replace(/\s*\([^)]*\)\s*/g, ' ').trim();

      var extraFields = {};
      for (var ec = 0; ec < extraColIndices.length; ec++) {
        var info = extraColIndices[ec];
        var v = String(row2[info.idx] || '').trim();
        if (v) extraFields[info.label] = v;
      }

      var mealObj = {
        name: mealName || cleanMeal,
        scheduledTime: scheduledTime,
        kcal: colKcal !== -1 ? Math.round(toNumberPtBr_(row2[colKcal]) || 0) : 0,
        proteinG: colProt !== -1 ? Math.round(toNumberPtBr_(row2[colProt]) || 0) : 0,
        carbsG: colCarb !== -1 ? Math.round(toNumberPtBr_(row2[colCarb]) || 0) : 0,
        fatG: colFat !== -1 ? Math.round(toNumberPtBr_(row2[colFat]) || 0) : 0,
        order: mealTemplates.length + 1,
      };
      if (Object.keys(extraFields).length > 0) {
        mealObj.extraFields = extraFields;
      }
      mealTemplates.push(mealObj);
    }
  }

  return {
    dietGoals: dietGoals,
    mealTemplates: mealTemplates,
    warnings: warnings,
  };
}

function findWeekNumForDate_(dateYmd, weekContext) {
  if (!weekContext.weeks || weekContext.weeks.length === 0) {
    return weekContext.currentWeek || 1;
  }
  var target = parseSheetDate_(dateYmd);
  if (!target) return weekContext.currentWeek || 1;
  var matched = weekContext.weeks[0].weekNum;
  for (var i = 0; i < weekContext.weeks.length; i++) {
    var w = weekContext.weeks[i];
    if (w.startDate && w.startDate.getTime() <= target.getTime()) {
      matched = w.weekNum;
    }
  }
  return matched;
}

function updateDiarioDeCargas_(ss, weeklyLoadSummary, weekContext) {
  if (!weeklyLoadSummary || weeklyLoadSummary.length === 0) return;
  var sheet = ss.getSheetByName('Diário de Cargas');
  if (!sheet) return;

  var values = sheet.getDataRange().getValues();
  // Descobrir colunas de cada semana (Sem 1..12)
  var weekHeaderRow = -1;
  var weekColMap = {}; // weekNum -> { cargaCol1Based, repsCol1Based }

  for (var r = 0; r < Math.min(values.length, 6); r++) {
    for (var c = 0; c < values[r].length; c++) {
      var cell = normExact_(values[r][c]);
      var m = cell.match(/^sem\s*(\d+)/);
      if (m) {
        weekHeaderRow = r;
        var wn = parseInt(m[1], 10);
        weekColMap[wn] = { cargaCol: c + 1, repsCol: c + 2 };
      }
    }
    if (weekHeaderRow !== -1) break;
  }

  if (weekHeaderRow === -1) return;

  // Mapear linhas de exercício por (sessionBase + exerciseBase) e só exerciseBase
  var exactRowMap = {};
  var exerciseOnlyRowMap = {};
  for (var r2 = weekHeaderRow + 2; r2 < values.length; r2++) {
    var sessName = normBase_(values[r2][0]);
    var exName = normBase_(values[r2][1]);
    if (!exName) continue;
    exactRowMap[sessName + '::' + exName] = r2 + 1;
    if (!exerciseOnlyRowMap[exName]) {
      exerciseOnlyRowMap[exName] = r2 + 1;
    }
  }

  for (var i = 0; i < weeklyLoadSummary.length; i++) {
    var item = weeklyLoadSummary[i];
    var wn2 = findWeekNumForDate_(item.dateKey, weekContext);
    var cols = weekColMap[wn2];
    if (!cols) continue;

    var key = normBase_(item.sessionName) + '::' + normBase_(item.exerciseName);
    var targetRow = exactRowMap[key] || exerciseOnlyRowMap[normBase_(item.exerciseName)];
    if (!targetRow) continue;

    sheet.getRange(targetRow, cols.cargaCol).setValue(item.loadKg);
    sheet.getRange(targetRow, cols.repsCol).setValue(item.repsOrSec);
  }
}

function updateAcompanhamento_(ss, weeklyAdherenceSummary, weekContext) {
  if (!weeklyAdherenceSummary || weeklyAdherenceSummary.length === 0) return;
  var sheet = ss.getSheetByName('Acompanhamento');
  if (!sheet || !weekContext.weeks) return;

  for (var i = 0; i < weeklyAdherenceSummary.length; i++) {
    var item = weeklyAdherenceSummary[i];
    var wn = findWeekNumForDate_(item.weekStartDate, weekContext);
    var weekInfo = null;
    for (var j = 0; j < weekContext.weeks.length; j++) {
      if (weekContext.weeks[j].weekNum === wn) {
        weekInfo = weekContext.weeks[j];
        break;
      }
    }
    if (!weekInfo) continue;

    if (weekContext.colDieta !== -1 && item.dietAdherencePct !== null) {
      sheet
        .getRange(weekInfo.rowIdx1Based, weekContext.colDieta + 1)
        .setValue(item.dietAdherencePct / 100);
    }
    if (weekContext.colTreino !== -1) {
      sheet
        .getRange(weekInfo.rowIdx1Based, weekContext.colTreino + 1)
        .setValue(item.completedWorkouts);
    }
  }
}

function writeMirrorTab_(ss, tabName, headers, rows) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }
  sheet.clearContents();
  var all = [headers].concat(rows);
  sheet.getRange(1, 1, all.length, headers.length).setValues(all);
}

function writeEstadoAtualTab_(ss, data, pushedAt) {
  var goals = data.dietGoals || {};
  var templates = data.workoutTemplates || [];
  var meals = (data.mealTemplates || []).filter(function (m) {
    return !m.archived;
  });

  var rows = [
    ['Última sincronização', pushedAt, '', ''],
    ['Meta Kcal', goals.kcalTarget || '', 'Proteína (g)', goals.proteinTargetG || ''],
    ['Carbo (g)', goals.carbsTargetG || '', 'Gordura (g)', goals.fatTargetG || ''],
    ['Água (ml)', goals.waterTargetMl || '', 'Treinos ativos', templates.length],
    ['Refeições ativas', meals.length, '', ''],
  ];
  writeMirrorTab_(
    ss,
    'Forge_Estado_Atual',
    ['Chave', 'Valor', 'Detalhe 1', 'Detalhe 2'],
    rows,
  );
}

function parseResumoEMetas_(ss, weekContext) {
  var sheet = ss.getSheetByName('Resumo & Metas');
  if (!sheet) return null;

  var values = sheet.getDataRange().getDisplayValues();
  var title = '';
  var subtitle = '';

  for (var r = 0; r < Math.min(values.length, 6); r++) {
    var line = values[r]
      .map(function (c) {
        return String(c || '').trim();
      })
      .filter(Boolean)
      .join(' ');
    if (!line) continue;
    if (!title) {
      title = line;
    } else if (!subtitle && normExact_(line).indexOf('como usar') === -1) {
      subtitle = line;
    }
  }

  // 1. Detectar linha de títulos das seções de KPIs (ex: EVOLUÇÃO CORPORAL | METAS NUTRICIONAIS / DIA | CONSISTÊNCIA & ADERÊNCIA)
  var sections = [];
  var sectionHeaderRow = -1;
  var sectionAnchors = []; // [{ title, labelCol }]
  var routineStartRow = -1;
  var criteriaStartRow = -1;

  for (var r2 = 0; r2 < values.length; r2++) {
    var rowText = values[r2]
      .map(function (c) {
        return String(c || '').trim();
      })
      .join(' ');
    var rowNorm = normExact_(rowText);
    if (rowNorm.indexOf('rotina semanal') !== -1 && routineStartRow === -1) {
      routineStartRow = r2;
    }
    if (rowNorm.indexOf('criterios objetivos') !== -1 && criteriaStartRow === -1) {
      criteriaStartRow = r2;
    }
  }

  var kpiSearchLimit = routineStartRow !== -1 ? routineStartRow : values.length;
  for (var r3 = 0; r3 < kpiSearchLimit; r3++) {
    var candidates = [];
    for (var c3 = 0; c3 < values[r3].length; c3++) {
      var cell3 = String(values[r3][c3] || '').trim();
      if (!cell3) continue;
      if (cell3 === cell3.toUpperCase() && /[A-Z]/.test(cell3)) {
        candidates.push({ title: cell3, labelCol: c3 });
      }
    }
    if (candidates.length >= 2) {
      sectionHeaderRow = r3;
      sectionAnchors = candidates;
      break;
    }
  }

  if (sectionHeaderRow !== -1) {
    for (var s = 0; s < sectionAnchors.length; s++) {
      var anchor = sectionAnchors[s];
      var nextAnchorCol =
        s + 1 < sectionAnchors.length
          ? sectionAnchors[s + 1].labelCol
          : values[sectionHeaderRow].length;
      var items = [];
      for (var r4 = sectionHeaderRow + 1; r4 < kpiSearchLimit; r4++) {
        var lbl = String(values[r4][anchor.labelCol] || '').trim();
        var val = '';
        for (var valCol = anchor.labelCol + 1; valCol < nextAnchorCol; valCol++) {
          var candidateVal = String(values[r4][valCol] || '').trim();
          if (candidateVal) {
            val = candidateVal;
            break;
          }
        }
        if (!lbl && !val) continue;
        if (lbl) {
          items.push({ label: lbl, value: val || '—' });
        }
      }
      if (items.length > 0) {
        sections.push({ title: anchor.title, items: items });
      }
    }
  }

  // 2. Ler tabela ROTINA SEMANAL INTEGRADA
  var weeklyRoutine = [];
  if (routineStartRow !== -1) {
    var routineHeaderRow = -1;
    var routineHeaders = [];
    var colDay = -1;
    var colWorkout = -1;
    var colTime = -1;
    var colPre = -1;
    var colNotes = -1;
    var extraCols = [];

    var routineLimit = criteriaStartRow !== -1 ? criteriaStartRow : values.length;
    for (var rr = routineStartRow + 1; rr < routineLimit; rr++) {
      for (var cc = 0; cc < values[rr].length; cc++) {
        if (normExact_(values[rr][cc]).indexOf('dia da semana') !== -1) {
          routineHeaderRow = rr;
          routineHeaders = values[rr].map(function (h) {
            return String(h || '').trim();
          });
          break;
        }
      }
      if (routineHeaderRow !== -1) break;
    }

    if (routineHeaderRow !== -1) {
      for (var hc = 0; hc < routineHeaders.length; hc++) {
        var hRaw = routineHeaders[hc];
        if (!hRaw) continue;
        var hNorm = normExact_(hRaw);
        if (hNorm.indexOf('dia da semana') !== -1) colDay = hc;
        else if (hNorm.indexOf('treino') !== -1) colWorkout = hc;
        else if (hNorm.indexOf('horario') !== -1) colTime = hc;
        else if (hNorm.indexOf('pre-treino') !== -1 || hNorm.indexOf('cafe da tarde') !== -1) {
          colPre = hc;
        } else if (hNorm.indexOf('foco') !== -1 || hNorm.indexOf('observa') !== -1) {
          colNotes = hc;
        } else {
          extraCols.push({ idx: hc, label: hRaw });
        }
      }

      for (var r5 = routineHeaderRow + 1; r5 < routineLimit; r5++) {
        var dayVal = colDay !== -1 ? String(values[r5][colDay] || '').trim() : '';
        var workoutVal =
          colWorkout !== -1 ? String(values[r5][colWorkout] || '').trim() : '';
        if (!dayVal || !workoutVal) continue;

        var dayObj = {
          day: dayVal,
          workout: workoutVal,
          suggestedTime:
            colTime !== -1 ? String(values[r5][colTime] || '').trim() || undefined : undefined,
          preWorkoutMeal:
            colPre !== -1 ? String(values[r5][colPre] || '').trim() || undefined : undefined,
          notes:
            colNotes !== -1 ? String(values[r5][colNotes] || '').trim() || undefined : undefined,
        };

        var extraFields = {};
        for (var ec = 0; ec < extraCols.length; ec++) {
          var exInfo = extraCols[ec];
          var exVal = String(values[r5][exInfo.idx] || '').trim();
          if (exVal) extraFields[exInfo.label] = exVal;
        }
        if (Object.keys(extraFields).length > 0) {
          dayObj.extraFields = extraFields;
        }
        weeklyRoutine.push(dayObj);
      }
    }
  }

  // 3. Ler CRITÉRIOS OBJETIVOS DE REAVALIAÇÃO & SEGURANÇA
  var criteria = [];
  if (criteriaStartRow !== -1) {
    for (var r6 = criteriaStartRow + 1; r6 < values.length; r6++) {
      var nonEmpty = [];
      for (var c6 = 0; c6 < values[r6].length; c6++) {
        var cell6 = String(values[r6][c6] || '').trim();
        if (cell6) nonEmpty.push(cell6);
      }
      if (nonEmpty.length >= 2) {
        criteria.push({
          label: nonEmpty[0],
          description: nonEmpty.slice(1).join(' '),
        });
      }
    }
  }

  if (sections.length === 0 && weeklyRoutine.length === 0 && criteria.length === 0) {
    return null;
  }

  return {
    title: title || undefined,
    subtitle: subtitle || undefined,
    currentWeek: weekContext.currentWeek,
    currentPhase: weekContext.currentPhase,
    cycleStartDate: weekContext.cycleStartDate,
    sections: sections,
    weeklyRoutine: weeklyRoutine,
    criteria: criteria,
  };
}
