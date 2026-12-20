// Detection-only boundary for the optional Combat module.
// This module never imports, injects, initializes, or executes Combat.
export function inspectCombatModule(){
  const three=typeof window!=="undefined"?window.THREE:null;
  const combat=typeof window!=="undefined"?window.Combat:null;
  const threeAvailable=!!(three&&typeof three.Vector3==="function");
  const combatAvailable=!!(combat&&typeof combat.init==="function");
  return {
    threeAvailable,
    combatAvailable,
    combat:combatAvailable?combat:null,
    status:!threeAvailable?"Combat: ожидание Three.js":combatAvailable?"Combat: модуль обнаружен, не активирован":"Combat: модуль не подключён"
  };
}
