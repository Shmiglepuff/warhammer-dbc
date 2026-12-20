// module/apps/campaign/index.mjs
// Единый роутер консоли «Штаб Кампании»:
//   • rogueTrader  → оригинальный Протекторат РТ (+ новая радиальная Свита и переключатель режимов)
//   • warfront     → Фронт Гвардии, Орден Астартес, Мир-Корабль, Кабал Друкхари
//   • inquisition  → Инквизиция, Труппа Арлекинов, Ковен Гемункулов
//   • warband      → Варбанда и Флот Корсаров Аэльдари («Протекторат без Патента»)

import { getCampaignModeDef } from "../../constants/campaign-modes.mjs";
import { getActiveCampaignMode } from "./state.mjs";
import { renderWarfrontView } from "./view-warfront.mjs";
import { renderInquisitionView } from "./view-inquisition.mjs";
import { renderWarbandView } from "./view-warband.mjs";

export function renderNonProtectorateCampaign({ D, snap, isGM }) {
  const modeKey = getActiveCampaignMode(snap.state);
  const def = getCampaignModeDef(modeKey);
  if (def.engine === "warfront") return renderWarfrontView({ D, snap, isGM });
  if (def.engine === "inquisition") return renderInquisitionView({ D, snap, isGM });
  if (def.engine === "warband") return renderWarbandView({ D, snap, isGM });
  return null;
}
