// module/helpers/hacking/ext/shell.mjs
// Движок №14: Командная строка CLI (sudo / decrypt / bypass / help / hint / stealth).

import { HACK_SHELL_CATALOG } from "../../../constants/hacking-extended.mjs";
import { applyTime, clamp, makeRng, randInt, shuffle } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "./custom.mjs";

function parseCustomShell(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const parts = t.split("|").map(s => s.trim());
    if (!parts[0]) continue;
    out.push({
      expected: parts[0],
      hint: parts[1] || `Выполните команду: ${parts[0].split(/\s+/)[0]}`,
      output: parts[2] ? parts[2].split(";") : [`[OK] Выполнено: ${parts[0]}`],
      chip: parts[0].split(/\s+/).slice(0, 2).join(" ")
    });
  }
  return out.slice(0, 10);
}

export function generateShellPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.shellMode || "hybrid";

  const hex4 = () => Array.from({ length: 4 }, () => "0123456789ABCDEF"[randInt(rng, 0, 15)]).join("");
  const hex2 = () => hex4().slice(0, 2);
  const nodeName = `NODE_${hex2()}`;
  const keyCode = hex4();
  const pidWatch = String(randInt(rng, 210, 889));
  const pidDecoy1 = String(randInt(rng, 101, 199));
  const pidDecoy2 = String(randInt(rng, 901, 989));
  const portA = randInt(rng, 12, 48);
  const portB = randInt(rng, 11, 39);
  const portSum = portA + portB;
  const sealHash = `${hex4().slice(0, 3)}X`;
  const spoofMac = `${hex2()}:${hex2()}:${hex2()}`;

  const stealthEnabled = ext.shellStealth === "on" || (ext.shellStealth !== "off" && lv >= 6);
  const maskChips = lv >= 8;

  const customSteps = parseCustomShell(ext.shellCustomScript);
  let steps;
  if (customSteps.length >= 1) {
    steps = customSteps;
  } else {
    const chain = {
      scan: {
        expected: "scan", cmd: "scan", phase: "recon",
        hint: "Просканируйте порты когитатора командой scan.",
        output: [
          `> СКАНИРОВАНИЕ ПОРТОВ... НАЙДЕН УЗЕЛ: ${nodeName}`,
          `> СТАТУС ЗАЩИТЫ: АКТИВНА · ОБНАРУЖЕН МОНИТОР АУДИТА`
        ],
        chip: "scan"
      },
      probe: {
        expected: `probe ${nodeName}`, cmd: "probe", phase: "recon",
        hint: `Снимите сигнатуру узла из вывода scan: probe <узел>.`,
        output: [
          `> ЗОНДИРОВАНИЕ ${nodeName}... УСПЕХ`,
          `> ИЗВЛЕЧЁН КЛЮЧ ШИФРА: KEY=${keyCode}`,
          `> ВНИМАНИЕ: АКТИВЕН СТОРОЖЕВОЙ ПРОЦЕСС ИСБ — ПРОВЕРЬТЕ ТАБЛИЦУ ПРОЦЕССОВ`
        ],
        chip: maskChips ? "probe <УЗЕЛ>" : `probe ${nodeName}`
      },
      ps: {
        expected: "ps --watch", cmd: "ps", phase: "breach",
        hint: "Просмотрите процессы охраны командой ps --watch, чтобы найти PID сторожа ICE_WATCHDOG.",
        output: [
          `  PID   ПРОЦЕСС         СТАТУС`,
          `  ${pidDecoy1}   sysd_core       OK`,
          `  ${pidWatch}   ice_watchdog    [ALERT · БЛОКИРОВКА]`,
          `  ${pidDecoy2}   vox_daemon      OK`
        ],
        chip: "ps --watch"
      },
      purge: {
        expected: `purge --pid ${pidWatch}`, cmd: "purge", phase: "breach",
        hint: `Остановите процесс ice_watchdog (из таблицы ps): purge --pid <PID>.`,
        output: [
          `> ПРОЦЕСС PID=${pidWatch} (ice_watchdog) ОСТАНОВЛЕН`,
          `> ТРЕВОЖНЫЙ КОНТУР ВРЕМЕННО ПОДАВЛЕН`
        ],
        chip: maskChips ? "purge --pid <PID>" : `purge --pid ${pidWatch}`
      },
      inspect: {
        expected: `inspect ${nodeName}`, cmd: "inspect", phase: "breach",
        hint: `Проверьте каналы маршрутизации узла: inspect <узел>.`,
        output: [
          `> ДИАГНОСТИКА ШЛЮЗА ${nodeName}:`,
          `> PORT_A=${portA} · PORT_B=${portB} · ЦЕЛЕВОЙ ТУННЕЛЬ = PORT_A + PORT_B`
        ],
        chip: maskChips ? "inspect <УЗЕЛ>" : `inspect ${nodeName}`
      },
      route: {
        expected: `route --port ${portSum}`, cmd: "route", phase: "breach",
        hint: `Сложите PORT_A + PORT_B из вывода inspect и перенаправьте трафик: route --port <СУММА>.`,
        output: [
          `> МАРШРУТ НА ПОРТ ${portSum} ОТКРЫТ`,
          `> ЗАЩИТНЫЙ БУФЕР ГОТОВ К ДЕШИФРОВКЕ`
        ],
        chip: maskChips ? "route --port <A+B>" : `route --port ${portSum}`
      },
      decrypt: {
        expected: `decrypt --key ${keyCode}`, cmd: "decrypt", phase: "breach",
        hint: `Расшифруйте буфер ключом KEY из вывода probe: decrypt --key <КЛЮЧ>.`,
        output: [
          `> ДЕШИФРОВКА KEY=${keyCode}... ПРИНЯТО`,
          `> КОНТРОЛЬНЫЙ ХЭШ ПЕЧАТИ: SEAL=${sealHash}`
        ],
        chip: maskChips ? "decrypt --key <КЛЮЧ>" : `decrypt --key ${keyCode}`
      },
      override: {
        expected: `override --seal ${sealHash}`, cmd: "override", phase: "breach",
        hint: `Перезапишите печать доступа хэшем SEAL из decrypt: override --seal <ХЭШ>.`,
        output: [
          `> ПЕЧАТЬ ${sealHash} ПЕРЕЗАПИСАНА`,
          `> ЯДРО ГОТОВО К ПРИВИЛЕГИРОВАННОМУ ОБХОДУ`
        ],
        chip: maskChips ? "override --seal <ХЭШ>" : `override --seal ${sealHash}`
      },
      bypass: {
        expected: lv >= 6 ? "sudo bypass --force" : "sudo bypass", cmd: "sudo", phase: "breach",
        hint: lv >= 6
          ? "Выполните привилегированный обход с флагом: sudo bypass --force"
          : "Завершите обход блокировки: sudo bypass",
        output: stealthEnabled
          ? [
            `> ROOT-ОБХОД ВЫПОЛНЕН — ДОСТУП ПОЛУЧЕН!`,
            `> [!] ВНИМАНИЕ: СИСТЕМА АУДИТА ЗАФИКСИРОВАЛА ВАШ СЛЕД!`,
            `> ДЛЯ СОКРЫТИЯ ВЗЛОМА ПОДМЕНИТЕ MAC НА ${spoofMac} И УНИЧТОЖЬТЕ ЛОГИ!`
          ]
          : [`> ROOT-ОБХОД ВЫПОЛНЕН · ДОСТУП К ЯДРУ ОТКРЫТ!`],
        chip: lv >= 6 ? "sudo bypass --force" : "sudo bypass"
      },
      spoof: {
        expected: `spoof --mac ${spoofMac}`, cmd: "spoof", phase: "stealth",
        hint: `Замаскируйте сигнатуру вторжения адресом из вывода bypass: spoof --mac <MAC>.`,
        output: [
          `> МАСКИРОВКА СИГНАТУРЫ: MAC=${spoofMac} ПРИМЕНЁН`,
          `> ОСТАЛОСЬ СТЕРЕТЬ ЖУРНАЛ АУДИТА (/var/log/audit)`
        ],
        chip: maskChips ? "spoof --mac <MAC>" : `spoof --mac ${spoofMac}`
      },
      shred: {
        expected: "shred /var/log/audit --force", cmd: "shred", phase: "stealth",
        hint: "Сотрите журнал аудита вторжений: shred /var/log/audit --force",
        output: [
          `> /var/log/audit ПЕРЕЗАПИСАН НУЛЯМИ (3 ПРОХОДА)`,
          `> СЛЕДЫ ВТОРЖЕНИЯ УНИЧТОЖЕНЫ — ЗАПЕЧАТАЙТЕ ВЫХОД`
        ],
        chip: "shred /var/log/audit --force"
      },
      seal: {
        expected: "seal --clean", cmd: "seal", phase: "stealth",
        hint: "Закройте чистый сеанс без тревоги командой: seal --clean",
        output: [`> СЕАНС ЧИСТО ЗАПЕЧАТАН · СИСТЕМА НЕ ОБНАРУЖИЛА ВЗЛОМ!`],
        chip: "seal --clean"
      }
    };

    if (lv <= 2 && !ext.shellSteps) {
      steps = [
        {
          ...chain.scan,
          output: [`> СКАНИРОВАНИЕ... НАЙДЕН КЛЮЧ ДОПУСКА: ${keyCode}`, `> ВВЕДИТЕ КОМАНДУ АВТОРИЗАЦИИ`]
        },
        {
          expected: `auth ${keyCode}`, cmd: "auth", phase: "breach",
          hint: `Передайте токен доступа: auth ${keyCode}`,
          output: [`> ТОКЕН ${keyCode} ПРИНЯТ · ЗАТВОР ГОТОВ К ОТКРЫТИЮ`],
          chip: `auth ${keyCode}`
        },
        {
          expected: "unlock", cmd: "unlock", phase: "breach",
          hint: "Откройте шлюз командой unlock.",
          output: ["> ШЛЮЗ РАЗБЛОКИРОВАН!"],
          chip: "unlock"
        }
      ];
    } else {
      const autoWant = lv <= 4 ? 4 : lv <= 6 ? 5 : lv === 7 ? 6 : lv === 8 ? 7 : lv === 9 ? 8 : 10;
      const want = clamp(ext.shellSteps || autoWant, 2, 10);
      const presetsByLen = {
        2: [chain.scan, { ...chain.bypass, expected: "sudo bypass", chip: "sudo bypass", output: ["> ДОСТУП ОТКРЫТ!"] }],
        3: [chain.scan, chain.probe, chain.bypass],
        4: [chain.scan, chain.probe, chain.decrypt, chain.bypass],
        5: [chain.scan, chain.probe, chain.decrypt, chain.bypass, stealthEnabled ? chain.shred : chain.override],
        6: stealthEnabled
          ? [chain.scan, chain.probe, chain.ps, chain.purge, chain.bypass, chain.shred]
          : [chain.scan, chain.probe, chain.ps, chain.purge, chain.decrypt, chain.bypass],
        7: stealthEnabled
          ? [chain.scan, chain.probe, chain.ps, chain.purge, chain.decrypt, chain.bypass, chain.shred]
          : [chain.scan, chain.probe, chain.ps, chain.purge, chain.decrypt, chain.override, chain.bypass],
        8: stealthEnabled
          ? [chain.scan, chain.probe, chain.ps, chain.purge, chain.decrypt, chain.bypass, chain.spoof, chain.shred]
          : [chain.scan, chain.probe, chain.ps, chain.purge, chain.inspect, chain.route, chain.decrypt, chain.bypass],
        9: stealthEnabled
          ? [chain.scan, chain.probe, chain.ps, chain.purge, chain.inspect, chain.route, chain.decrypt, chain.bypass, chain.shred]
          : [chain.scan, chain.probe, chain.ps, chain.purge, chain.inspect, chain.route, chain.decrypt, chain.override, chain.bypass],
        10: stealthEnabled
          ? [chain.scan, chain.probe, chain.ps, chain.purge, chain.inspect, chain.route, chain.decrypt, chain.bypass, chain.spoof, chain.shred]
          : [chain.scan, chain.probe, chain.ps, chain.purge, chain.inspect, chain.route, chain.decrypt, chain.override, chain.bypass]
      };
      steps = (presetsByLen[want] || presetsByLen[6]).map(s => ({ ...s }));
      const hasSpoof = steps.some(s => s.cmd === "spoof");
      const hasShred = steps.some(s => s.cmd === "shred");
      const bypassIdx = steps.findIndex(s => s.cmd === "sudo");
      if (bypassIdx >= 0 && want > 2) {
        steps[bypassIdx] = {
          ...steps[bypassIdx],
          output: (hasSpoof && hasShred)
            ? [
              `> ROOT-ОБХОД ВЫПОЛНЕН — ДОСТУП ПОЛУЧЕН!`,
              `> [!] ВНИМАНИЕ: СИСТЕМА АУДИТА ЗАФИКСИРОВАЛА ВАШ СЛЕД!`,
              `> ДЛЯ СОКРЫТИЯ ВЗЛОМА ПОДМЕНИТЕ MAC НА ${spoofMac} И УНИЧТОЖЬТЕ ЛОГИ!`
            ]
            : hasShred
              ? [
                `> ROOT-ОБХОД ВЫПОЛНЕН — ДОСТУП ПОЛУЧЕН!`,
                `> [!] ВНИМАНИЕ: СИСТЕМА АУДИТА ЗАФИКСИРОВАЛА ВАШ СЛЕД!`,
                `> УНИЧТОЖЬТЕ ЖУРНАЛ АУДИТА (/var/log/audit) ДЛЯ СОКРЫТИЯ ВЗЛОМА!`
              ]
              : [`> ROOT-ОБХОД ВЫПОЛНЕН · ДОСТУП К ЯДРУ ОТКРЫТ!`]
        };
      }
      if (hasShred && steps[steps.length - 1]?.cmd === "shred") {
        steps[steps.length - 1] = {
          ...steps[steps.length - 1],
          output: [`> /var/log/audit СТЁРТ · СЛЕДЫ ВЗЛОМА ПОЛНОСТЬЮ СКРЫТЫ!`]
        };
      }
    }
  }

  const extraChips = ["status", "ping", "whoami"].slice(0, lv >= 6 ? 2 : 1);
  const commandChips = shuffle(rng, [...steps.map(s => s.chip || s.expected), ...extraChips]);
  const maxMistakes = custom?.maxMistakes || clamp(Math.max(3, 6 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 2, 8);
  const timeSec = applyTime(Math.round((50 + steps.length * 17) * (assist?.timeMult || 1)), custom);

  return {
    kind: "shell",
    mode,
    level: lv,
    stealthEnabled,
    maskChips,
    steps,
    commandChips,
    catalog: HACK_SHELL_CATALOG,
    maxMistakes,
    timeSec
  };
}

export function evaluateShellInput(puzzle, stepIdx, rawInput) {
  const clean = String(rawInput || "").trim().replace(/\s+/g, " ");
  if (!clean) return { kind: "noop", lines: [] };
  const lower = clean.toLowerCase();

  if (lower === "clear" || lower === "cls") {
    return { kind: "clear", lines: [] };
  }
  if (lower === "help" || lower === "?") {
    return {
      kind: "help",
      lines: [
        "── СПРАВОЧНИК КОМАНД КОГИТАТОРА ──",
        ...puzzle.catalog.map(c => `  ${c.syntax.padEnd(24)} — ${c.desc}`)
      ]
    };
  }
  if (lower.startsWith("man ")) {
    const q = lower.slice(4).trim();
    const item = puzzle.catalog.find(c => c.cmd === q);
    return {
      kind: "help",
      lines: item
        ? [`[MAN] ${item.syntax} — ${item.desc}`]
        : [`[MAN] Неизвестная команда «${q}». Введите help.`]
    };
  }
  const cur = puzzle.steps[stepIdx];
  if (!cur) return { kind: "noop", lines: [] };

  if (lower === "hint" || lower === "status") {
    return {
      kind: "hint",
      lines: [
        `[ПРОТОКОЛ · ШАГ ${stepIdx + 1}/${puzzle.steps.length}] ${cur.hint}`
      ]
    };
  }

  const expectedNorm = String(cur.expected || "").trim().replace(/\s+/g, " ").toLowerCase();
  if (lower === expectedNorm) {
    const nextStep = stepIdx + 1;
    return {
      kind: "ok",
      outputLines: cur.output || [`[OK] ${cur.expected}`],
      nextStep,
      done: nextStep >= puzzle.steps.length
    };
  }

  const enteredCmd = lower.split(" ")[0];
  const expectedCmd = expectedNorm.split(" ")[0];
  if (enteredCmd === expectedCmd) {
    return {
      kind: "error",
      lines: [`[ОШИБКА СИНТАКСИСА] Команда «${enteredCmd}» верна, но неверные параметры/флаги. Введите hint для проверки.`]
    };
  }
  return {
    kind: "error",
    lines: [`[ОТКАЗ] Команда «${clean}» отклонена на шаге ${stepIdx + 1}. Введите help или hint.`]
  };
}
