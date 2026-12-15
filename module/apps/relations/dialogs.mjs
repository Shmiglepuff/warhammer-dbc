// module/apps/relations/dialogs.mjs
// Тонкий фасад диалогов системы связей (DialogV2 / WhDialog):
//   - ./dialogs/link-dialog.mjs          — openRelationLinkDialog (направление стрелки name="dirMode")
//   - ./dialogs/known-npcs-dialog.mjs    — openKnownNpcsManager (мгновенный 1-клик переключатель data-qvis=)
//   - ./dialogs/faction-dialogs.mjs      — openFactionDialog, openFactionAttitudeDialog
//   - ./dialogs/dossier-token-dialogs.mjs — openNpcDossierDialog, openPlaceTokenDialog

export { openRelationLinkDialog } from "./dialogs/link-dialog.mjs";
export { openKnownNpcsManager } from "./dialogs/known-npcs-dialog.mjs";
export { openFactionDialog, openFactionAttitudeDialog } from "./dialogs/faction-dialogs.mjs";
export { openNpcDossierDialog, openPlaceTokenDialog } from "./dialogs/dossier-token-dialogs.mjs";
