import Phaser from 'phaser';
import { CareerManager } from './core/CareerManager';
import { GameSimulation } from './core/GameSimulation';
import { DeckCardId, ManagerId, PerkId } from './core/types';
import { ShipPlayScene } from './scenes/ShipPlayScene';
import type { HudToSceneActions, SceneToHudHooks } from './ui/HudContracts';
import { HudController } from './ui/HudController';

const career = new CareerManager(undefined, 'justin');
const appEl = document.getElementById('app')!;

let playScene: ShipPlayScene | null = null;

/**
 * The scene through the HUD contract (see ui/HudContracts.ts). `requestUseStation` and
 * `skipRivalPlayback` are called optionally so a scene build without them cannot crash the HUD.
 */
function sceneActions(): Partial<HudToSceneActions> | null {
  return playScene as unknown as Partial<HudToSceneActions> | null;
}

function createPreviewSim(playerId: ManagerId): GameSimulation {
  return new GameSimulation({
    shipIndex: 0,
    playerId,
    difficulty: career.state.difficulty,
    playerGadgetId: career.state.loadout.gadgetId,
    gadgetOverclocks: career.state.gadgetOverclocks,
    playerDeckCards: career.getActiveDeckCards(),
    playerPerks: career.state.perks,
    upgradedCards: career.state.upgradedCards,
    shuffleRooms: career.state.loadout.shuffleRooms,
  });
}

function launchShip(shipIndex: number): void {
  career.state.currentShipIndex = shipIndex;
  const mutator = career.rollMutatorForCurrentShip();
  const sim = new GameSimulation({
    shipIndex,
    playerId: career.state.playerId,
    mutatorId: mutator.id,
    difficulty: career.state.difficulty,
    playerPerks: career.state.perks,
    playerGadgetId: career.state.loadout.gadgetId,
    gadgetOverclocks: career.state.gadgetOverclocks,
    pipPenalty: career.state.pipPenaltyNextShip,
    playerDeckCards: career.getActiveDeckCards(),
    upgradedCards: career.state.upgradedCards,
    shuffleRooms: career.state.loadout.shuffleRooms,
    grudgeHolders: career.state.grudgeHolders,
    bonusShutters: career.state.bonusShutters,
  });
  playScene?.loadSimulation(sim);
}

const hud = new HudController(appEl, career, {
  onSelectCharacterPreview: (playerId: ManagerId) => {
    career.setSelectedCharacter(playerId);
    playScene?.loadSimulation(createPreviewSim(playerId));
  },
  onStartCareerRun: (startShipIndex: number, playerId: ManagerId) => {
    career.resetRun(undefined, playerId);
    launchShip(startShipIndex);
  },
  onEndSprint: () => {
    playScene?.requestEndSprint();
  },
  onUndo: () => {
    playScene?.requestUndo();
  },
  onResetSprint: () => {
    playScene?.requestResetSprint();
  },
  onHustle: () => {
    playScene?.requestHustle();
  },
  onWalkHelipad: () => {
    playScene?.walkToHelipad();
  },
  onWalkToRoom: (roomId) => {
    playScene?.walkToRoom(roomId);
  },
  onPlayCardOnRoom: (handUid, roomId) => {
    playScene?.playCardDirectlyOnRoom(handUid, roomId);
  },
  onDirectPrincipledFix: (roomId) => {
    playScene?.executeDirectRoomChoice('principled', roomId);
  },
  onDirectAiShortcut: (roomId) => {
    playScene?.executeDirectRoomChoice('shortcut', roomId);
  },
  onDirectGitBlame: (roomId) => {
    playScene?.executeDirectRoomChoice('blame', roomId);
  },
  onPledgeSaveShip: () => {
    playScene?.requestPledgeSaveShip();
  },
  onUseStation: (roomId) => {
    sceneActions()?.requestUseStation?.(roomId);
  },
  onSkipRivalTurns: () => {
    sceneActions()?.skipRivalPlayback?.();
  },
  onUseGadget: () => {
    playScene?.requestUseGadget();
  },
  onUseLoot: () => {
    playScene?.requestUseLoot();
  },
  onTogglePinCard: (handUid: string) => {
    playScene?.requestTogglePinCard(handUid);
  },
  onCycleGameSpeed: () => {
    if (!playScene) return 1;
    return playScene.cycleGameSpeed();
  },
  getGameSpeed: () => playScene?.gameSpeed ?? 1,
  onBeginCardDrag: (handUid: string) => {
    playScene?.beginCardDrag(handUid);
  },
  onMoveCardDrag: (clientX: number, clientY: number) => {
    playScene?.updateCardDragClientPoint(clientX, clientY);
  },
  onEndCardDrag: (clientX: number, clientY: number) => {
    return playScene?.endCardDragAtClientPoint(clientX, clientY) ?? false;
  },
  onToggleBeautifyFx: () => {
    if (!playScene) return true;
    return playScene.toggleBeautifyFx();
  },
  onHoverRival: (id) => {
    if (playScene) playScene.hoveredRivalId = id;
  },
  onHoverMoveGauge: (hovering) => {
    if (playScene) playScene.hoveredMoveGauge = hovering;
  },
  onSelectHandCard: (handUid) => {
    playScene?.selectOrToggleHandCard(handUid);
  },
  onCancelHandSelection: () => {
    playScene?.cancelHandSelection();
  },
  onHoverHandCard: (handUid) => {
    if (playScene) playScene.hoveredHandUid = handUid;
  },
  getSelectedHandUid: () => playScene?.selectedHandUid ?? null,
  onCompletePerkDraft: (freePerkId: PerkId, upgradedCardId?: DeckCardId) => {
    career.grantFreePerk(freePerkId);
    if (upgradedCardId) {
      career.upgradeCard(upgradedCardId);
    }
    launchShip(career.state.currentShipIndex);
  },
  onRestartFromPostMortem: () => {
    career.resetRun(undefined, career.state.playerId);
    launchShip(0);
  },
  onSwitchCharacterFromPostMortem: () => {
    playScene?.loadSimulation(createPreviewSim(career.state.playerId));
    hud.showTitleModal('dossier', false);
  },
  onOverlayInputBlockChange: (blocked: boolean) => {
    if (playScene) {
      playScene.inputEnabled = !blocked;
    }
  },
});

const getHiDpiStageSize = (): { cssW: number; cssH: number; fbW: number; fbH: number } => {
  const stageEl = document.getElementById('game-container');
  const cssW = Math.max(640, stageEl?.clientWidth || window.innerWidth);
  const cssH = Math.max(420, stageEl?.clientHeight || window.innerHeight);
  // Supersample at least 2x even on 1x displays so NEAREST pixel art & UI text render razor-crisp
  const ss = Math.min(2.5, Math.max(2.0, window.devicePixelRatio || 1));
  return {
    cssW,
    cssH,
    fbW: Math.round(cssW * ss),
    fbH: Math.round(cssH * ss),
  };
};

const initialStage = getHiDpiStageSize();

const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: initialStage.fbW,
  height: initialStage.fbH,
  backgroundColor: '#060b19',
  render: {
    antialias: true,
    roundPixels: false,
    powerPreference: 'high-performance',
  },
  scale: {
    mode: Phaser.Scale.NONE,
  },
  scene: [ShipPlayScene],
};

const game = new Phaser.Game(gameConfig);

const syncHiDpiCanvas = (): void => {
  const stageEl = document.getElementById('game-container');
  if (!stageEl || !game.canvas) return;
  const { cssW, cssH, fbW, fbH } = getHiDpiStageSize();
  game.canvas.style.width = `${cssW}px`;
  game.canvas.style.height = `${cssH}px`;
  if (Math.abs(game.scale.width - fbW) > 1 || Math.abs(game.scale.height - fbH) > 1) {
    game.scale.resize(fbW, fbH);
  }
  game.scale.updateBounds();
};

window.addEventListener('resize', syncHiDpiCanvas);
const stageTargetEl = document.getElementById('game-container');
if (stageTargetEl && typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => syncHiDpiCanvas());
  ro.observe(stageTargetEl);
}

game.events.once('ready', () => {
  syncHiDpiCanvas();
  playScene = game.scene.getScene('ShipPlayScene') as ShipPlayScene;

  // Scene -> HUD hooks: every property of SceneToHudHooks (plain public properties on the scene).
  const hooks = playScene as unknown as SceneToHudHooks;
  hooks.onHudSync = (sim, isAnimating) => {
    hud.render(sim, isAnimating);
  };
  hooks.onHoverInspect = (info) => {
    hud.renderHoverInspector(info);
  };
  hooks.onRoomQuickMenu = (payload) => {
    hud.showRoomQuickMenu(payload);
  };
  hooks.onWorldAnchorsSync = (anchors) => {
    hud.syncWorldAnchors(anchors);
  };
  hooks.onTurnBanner = (state) => {
    hud.setTurnBanner(state);
  };
  hooks.onTurnLogLine = (line) => {
    hud.pushTurnLogLine(line);
  };
  hooks.onRivalPlaybackChange = (active) => {
    hud.setRivalPlayback(active);
  };
  hooks.onEndTurnWarning = (info) => {
    hud.setEndTurnWarning(info);
  };

  playScene.onOfferPulse = (kind, relicPing) => {
    hud.pulseOfferTicker(kind, relicPing);
  };
  playScene.onHelipadShowdown = (winnerId, compK, title, losers) => {
    hud.showHelipadShowdownBanner(winnerId, compK, title, losers);
  };
  playScene.onMatchFinished = (sim) => {
    if (sim.outcome === 'player_escaped' || sim.outcome === 'player_saved_ship') {
      const p = sim.player;
      const savedShip = sim.outcome === 'player_saved_ship';
      const offerIdx = Math.max(1, p.escapedChopperIndex ?? 1);
      const offer = sim.getOfferForChopper(offerIdx);
      const bd = p.compBreakdown;
      const medals = sim.evaluateVoyageMedals();
      const { careerCleared, quotaFailedLayoff } = career.recordShipVictory({
        shipName: sim.shipConfig.name,
        sprintsSurvived: sim.sprint,
        escapedOrder: sim.escapedOrder,
        sunkManager: sim.sunkScapegoatId,
        playerCompK: p.compEarnedK,
        signingCashEarnedK: bd?.signingCashK,
        medals,
        offerTitle: savedShip ? 'Turnaround Founder Equity' : offer.title,
        grifts: p.stats.aiDemos,
        realFixes: p.stats.realFixes,
        engineersBurned: 0,
      });

      if (quotaFailedLayoff) {
        hud.showPostMortemModal(sim, false, true);
      } else if (careerCleared) {
        hud.showPostMortemModal(sim, true);
      } else {
        const perkChoices = career.rollPerkChoices(3);
        hud.showPerkDraftModal(sim, perkChoices, sim.sunkScapegoatId);
      }
    } else {
      hud.showPostMortemModal(sim, false);
    }
  };

  const defaultChar: ManagerId = career.state.playerId ?? 'justin';
  hud.showTitleModal();
  playScene.loadSimulation(createPreviewSim(defaultChar));
});
