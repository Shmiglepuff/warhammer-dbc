// module/apps/protectorate-ui.mjs
// Тонкий фасад UI Протектората. Декомпозирован в module/apps/protectorate/*.mjs.

export { renderProtectorateView } from "./protectorate/view-columns.mjs";
export { openAcquisitionDialog } from "./protectorate/dialogs.mjs";
export {
  handleProtectorateAction,
  handleProtectorateFieldChange,
  handleProtectorateSubmit,
  wireCampaignRetinueDrag
} from "./protectorate/controller.mjs";
