export const int = n => Number.isFinite(+n) ? Math.max(0, Math.floor(+n)) : 0;
export const clamp = (n, max) => Math.min(int(n),int(max));

// Вне боя эффекты ограничены сценой и временем мира, без вечных бафов от прошлого боя.
export function chaosStamp(clock, v, duration="battle") {
  // Foundry объединяет вложенные объекты флагов. При повторном наложении
  // сбрасываем старые границы, в том числе при переходе сцена → бой.
  const stamp = {v,id:clock.id,scene:clock.scene,until:null,turn:null,expires:null};
  if (duration==="permanent") return {...stamp,id:null,scene:null};
  if (duration==="battle") return stamp;
  const {round,own,turn,time} = clock;
  const next = duration==="start" || duration==="end";
  const rounds = next ? 1 : int(duration);
  if (!clock.id) return {...stamp,expires:time+5*rounds};
  return {...stamp,until:round + (next && own>turn ? 0 : rounds),turn:next && own>=0 ? own + (duration==="end" ? 1 : 0) : turn};
}
