// The heavy fleet catalogue loads only on demand. A player never creates world actors.
export function registerVoidFleetControls() {
  const load = () => import("../void-squadron.mjs");
  const fleet = () => load().then(m => m.registerVoidFleetAPI());
  game.warhammerDBC.openVoidFleet = fleet;
  if (!game.user.isGM) return;
  Hooks.on("renderCompendium", (app, html) => {
    if (app.collection?.collection !== "warhammer-dbc.void-adversaries") return;
    const root = html?.querySelector ? html : html?.[0];
    const head = root?.querySelector(".directory-header, .header-actions, .directory-list");
    if (!head || root.querySelector(".dbc-spawn-squadron")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dbc-spawn-squadron";
    btn.innerHTML = '<i class="fa-solid fa-shuttle-space" aria-hidden="true"></i><span>Создать эскадру · 1d10</span>';
    btn.addEventListener("click", async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const { selectVoidSquadron, createVoidSquadron } = await fleet();
        const roll = await new Roll("1d10").evaluate();
        const group = selectVoidSquadron(roll.total);
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Книга Пустоты · Готовые эскадры" },
          content: "<p>Выпало " + roll.total + " — " + group.name + ".</p><p>Создать корабли в списке актёров этого мира?</p>",
          defaultYes: false
        });
        if (ok) await createVoidSquadron(roll.total);
      } catch (error) {
        console.error("Warhammer DBC | Книга Пустоты", error);
        ui.notifications.error("Не удалось создать эскадру.");
      } finally { btn.disabled = false; }
    });
    if (head.matches(".directory-list")) head.before(btn);
    else head.append(btn);
  });
}
