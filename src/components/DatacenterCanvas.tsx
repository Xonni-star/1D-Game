import { useEffect, useRef, useState } from 'react';
import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import { CATALOG } from '../catalog';
import { canPlaceInRack, useGameStore } from '../store';
import {
  getAssetTexture,
  getCableVisualState,
  getDeviceVisualState,
  loadDatacenterAssets,
  type DatacenterAssetKey,
} from '../asset-manager';
import { SCENE_CONFIG } from '../renderer-config';

type WorldToolMode =
  | 'select'
  | 'build'
  | 'shop'
  | 'inventory'
  | 'cable'
  | 'power'
  | 'network'
  | 'info'
  | 'destroy';

interface DatacenterCanvasProps {
  toolMode?: WorldToolMode;
  onCableConnect?: (
    aDeviceId: string,
    aPortId: string,
    bDeviceId: string,
    bPortId: string,
    catalogId?: string,
    lengthM?: number,
    label?: string,
  ) => boolean;
  onCableRemove?: (cableId: string) => void;
}

export function DatacenterCanvas({
  toolMode = 'select',
  onCableConnect,
  onCableRemove,
}: DatacenterCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const panRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    deviceId?: string;
  } | null>(null);
  const [assetsReady, setAssetsReady] = useState(false);
  const [cableStart, setCableStart] = useState<{ deviceId: string; portId: string } | null>(null);

  const game = useGameStore((store) => store.game);
  const placeRack = useGameStore((store) => store.placeRack);
  const placeDevice = useGameStore((store) => store.placeDevice);
  const setSelectedDevice = useGameStore((store) => store.setSelectedDevice);
  const setNotice = useGameStore((store) => store.setNotice);
  const restartDevice = useGameStore((store) => store.restartDevice);
  const repairDevice = useGameStore((store) => store.repairDevice);
  const configureDevice = useGameStore((store) => store.configureDevice);
  const renameDevice = useGameStore((store) => store.renameDevice);
  const renameRack = useGameStore((store) => store.renameRack);
  const moveRack = useGameStore((store) => store.moveRack);
  const decommissionDevice = useGameStore((store) => store.decommissionDevice);
  const setDeviceStatus = useGameStore((store) => store.setDeviceStatus);

  useEffect(() => {
    let active = true;
    void loadDatacenterAssets().then(() => {
      if (active) setAssetsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    const app = new Application();

    void app.init({
      width: SCENE_CONFIG.worldWidth,
      height: SCENE_CONFIG.worldHeight,
      background: '#081421',
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    }).then(() => {
      if (disposed) return;
      appRef.current = app;
      app.stage.scale.set(SCENE_CONFIG.defaultScale);
      app.stage.position.set(0, 0);
      if (hostRef.current) hostRef.current.replaceChildren(app.canvas);
    });

    return () => {
      disposed = true;
      appRef.current = null;
      app.stage.removeChildren();
      if (hostRef.current) hostRef.current.replaceChildren();
    };
  }, []);

  useEffect(() => {
    const app = appRef.current;
    if (!app) return;

    app.stage.removeChildren();
    const world = new Container();
    app.stage.addChild(world);

    const room = new Graphics();
    room.rect(0, 0, SCENE_CONFIG.worldWidth, SCENE_CONFIG.worldHeight);
    room.fill({ color: 0x081421 });
    room.rect(0, SCENE_CONFIG.floorTop, SCENE_CONFIG.worldWidth, SCENE_CONFIG.worldHeight - SCENE_CONFIG.floorTop);
    room.fill({ color: 0x111c26 });
    for (let x = 0; x < SCENE_CONFIG.worldWidth; x += 80) {
      room.moveTo(x, SCENE_CONFIG.floorTop);
      room.lineTo(x - 40, SCENE_CONFIG.worldHeight);
    }
    for (let y = SCENE_CONFIG.floorTop; y < SCENE_CONFIG.worldHeight; y += 20) {
      room.moveTo(0, y);
      room.lineTo(SCENE_CONFIG.worldWidth, y);
    }
    room.stroke({ color: 0x1a2c3a, width: 1 });

    room.rect(0, 90, SCENE_CONFIG.worldWidth, 510);
    room.fill({ color: 0x0a1a28, alpha: 0.35 });
    room.rect(0, 95, SCENE_CONFIG.worldWidth, 10);
    room.fill({ color: 0x1d3a4f });
    room.rect(0, 105, SCENE_CONFIG.worldWidth, 4);
    room.fill({ color: 0x2dd4bf, alpha: 0.16 });

    const ceilingLights = [150, 380, 610, 840, 1070];
    ceilingLights.forEach((x) => {
      room.roundRect(x - 38, 112, 76, 8, 4);
      room.fill({ color: 0xc4f6ec, alpha: 0.9 });
      room.rect(x - 56, 120, 112, 18);
      room.fill({ color: 0x71dec8, alpha: 0.08 });
    });

    room.rect(1015, 235, 105, 285);
    room.fill({ color: 0x0d1d2a });
    room.rect(1038, 260, 58, 260);
    room.fill({ color: 0x18384a });
    room.rect(1090, 368, 5, 12);
    room.fill({ color: 0x64d5be });

    for (let x = 105; x < 1000; x += 230) {
      room.roundRect(x - 24, 500, 188, 18, 5);
      room.fill({ color: 0x123044 });
      room.rect(x - 18, 504, 176, 3);
      room.fill({ color: 0x2dd4bf, alpha: 0.35 });
      room.rect(x - 18, 510, 176, 3);
      room.fill({ color: 0x1e5d66, alpha: 0.5 });
    }

    [110, 350, 590, 830].forEach((x) => {
      room.roundRect(x - 12, 130, 96, 38, 5);
      room.fill({ color: 0x17384a });
      room.rect(x - 4, 138, 80, 22);
      room.fill({ color: 0x0d2332 });
      for (let fanX = x + 4; fanX < x + 68; fanX += 22) {
        room.circle(fanX, 149, 7);
        room.fill({ color: 0x4b7184 });
        room.circle(fanX, 149, 2);
        room.fill({ color: 0x9edbd0 });
      }
    });
    world.addChild(room);

    if (assetsReady) {
      const doorTexture = getAssetTexture('door');
      if (doorTexture) {
        const door = new Sprite(doorTexture);
        door.x = 1435;
        door.y = 315;
        door.width = 105;
        door.height = 285;
        door.alpha = 0.92;
        world.addChild(door);
      }
      const coolingTexture = getAssetTexture('cooling');
      if (coolingTexture) {
        [80, 390, 700].forEach((x) => {
          const coolingUnit = new Sprite(coolingTexture);
          coolingUnit.x = x;
          coolingUnit.y = 128;
          coolingUnit.width = 96;
          coolingUnit.height = 38;
          world.addChild(coolingUnit);
        });
      }
    }

    const racks = game.devices.filter((device) => CATALOG[device.catalogId]?.category === 'rack');
    const rackSlots = [...SCENE_CONFIG.rackSlots];
    const rackPositionById = new Map<string, number>();

    rackSlots.forEach((slotX, index) => {
      const rack = racks.find((entry) => (entry.rackX ?? 0) % 4 === index);
      if (!rack) {
        if (game.placementMode === 'rack') {
          const outline = new Graphics();
          outline.roundRect(slotX, SCENE_CONFIG.rackTop, SCENE_CONFIG.rackWidth, SCENE_CONFIG.rackHeight, 8);
          outline.fill({ color: 0x123b3d, alpha: 0.35 });
          outline.stroke({ color: 0x67dfc7, width: 3, alpha: 0.8 });
          outline.eventMode = 'static';
          outline.cursor = 'copy';
          outline.on('pointertap', () => placeRack(index, 0));
          world.addChild(outline);

          const hint = new Text({
            text: 'Gestell platzieren',
            style: { fontFamily: 'monospace', fontSize: 12, fill: 0x67dfc7 },
          });
          hint.x = slotX + 18;
          hint.y = SCENE_CONFIG.rackTop + 170;
          world.addChild(hint);
        }
        return;
      }

      const rackX = slotX;
      rackPositionById.set(rack.id, rackX);
      const rackShadow = new Graphics();
      rackShadow.roundRect(rackX - 18, SCENE_CONFIG.rackTop + SCENE_CONFIG.rackHeight - 8, SCENE_CONFIG.rackWidth + 36, SCENE_CONFIG.rackShadowHeight, 10);
      rackShadow.fill({ color: 0x02070b, alpha: 0.7 });
      world.addChild(rackShadow);

      const rackGraphic = new Graphics();
      rackGraphic.roundRect(rackX, SCENE_CONFIG.rackTop, SCENE_CONFIG.rackWidth, SCENE_CONFIG.rackHeight, 8);
      rackGraphic.fill({ color: 0x101820 });
      rackGraphic.stroke({
        color: rack.id === game.selectedDeviceId ? 0x67dfc7 : 0x405466,
        width: rack.id === game.selectedDeviceId ? 4 : 2,
      });

      rackGraphic.rect(rackX + 14, SCENE_CONFIG.rackTop + 18, SCENE_CONFIG.rackWidth - 28, SCENE_CONFIG.rackHeight - 36);
      rackGraphic.fill({ color: 0x192631 });
      rackGraphic.stroke({ color: 0x263c4b, width: 2 });

      for (let unit = 0; unit < 42; unit += 1) {
        const unitY = SCENE_CONFIG.rackTop + SCENE_CONFIG.rackHeight - 30 - unit * SCENE_CONFIG.unitHeight;
        rackGraphic.moveTo(rackX + 20, unitY);
        rackGraphic.lineTo(rackX + SCENE_CONFIG.rackWidth - 20, unitY);
      }
      rackGraphic.stroke({ color: 0x2b3d48, width: 1 });

      for (let unit = 42; unit >= 1; unit -= 5) {
        const unitY = SCENE_CONFIG.rackTop + SCENE_CONFIG.rackHeight - 30 - (42 - unit) * SCENE_CONFIG.unitHeight;
        const unitLabel = new Text({
          text: String(unit).padStart(2, '0'),
          style: { fontFamily: 'monospace', fontSize: 8, fill: 0x71899a },
        });
        unitLabel.x = rackX + 4;
        unitLabel.y = unitY - 5;
        world.addChild(unitLabel);
      }

      rackGraphic.circle(rackX + 26, SCENE_CONFIG.rackTop + 16, 4);
      rackGraphic.fill({ color: rack.status === 'online' ? 0x58d8ac : 0x7e4b55 });
      rackGraphic.circle(rackX + SCENE_CONFIG.rackWidth - 26, SCENE_CONFIG.rackTop + 16, 4);
      rackGraphic.fill({ color: rack.status === 'online' ? 0x58d8ac : 0x7e4b55 });

      if (assetsReady) {
        const rackTexture = getAssetTexture('rack');
        if (rackTexture) {
          const rackSprite = new Sprite(rackTexture);
          rackSprite.x = rackX;
          rackSprite.y = SCENE_CONFIG.rackTop;
          rackSprite.width = SCENE_CONFIG.rackWidth;
          rackSprite.height = SCENE_CONFIG.rackHeight;
          rackSprite.alpha = rack.status === 'online' ? 0.72 : 0.42;
          world.addChild(rackSprite);
        }
      }

      rackGraphic.eventMode = 'static';
      rackGraphic.cursor = 'pointer';
      rackGraphic.on('pointertap', () => {
        if (toolMode === 'destroy') {
          if (window.confirm(`${rack.name} wirklich entfernen?`)) decommissionDevice(rack.id);
        } else if (toolMode === 'build') {
          setNotice(`${rack.name} ausgewählt; Ziehe Hardware aus dem Inventar.`);
          setSelectedDevice(rack.id);
        } else {
          setSelectedDevice(rack.id);
          setContextMenu(null);
          setNotice(`${rack.name} ausgewählt.`);
        }
      });
      rackGraphic.on('rightclick', (event) => {
        event.preventDefault();
        setContextMenu({
          x: event.clientX,
          y: event.clientY,
          deviceId: rack.id,
        });
      });

      if (assetsReady) {
        const airflowTexture = getAssetTexture('effect-airflow');
        if (airflowTexture) {
          [0, 1, 2].forEach((index) => {
            const airflow = new Sprite(airflowTexture);
            airflow.x = 300 + index * 260 + ((game.tick * 4) % 40);
            airflow.y = 138 + (index % 2) * 12;
            airflow.width = 80;
            airflow.height = 24;
            airflow.alpha = 0.18;
            world.addChild(airflow);
          });
        }
      }

      game.cables.forEach((cable) => {
        const deviceA = game.devices.find((device) => device.id === cable.a.deviceId);
        const deviceB = game.devices.find((device) => device.id === cable.b.deviceId);
        if (!deviceA || !deviceB) return;
        const rackA = deviceA.rackId ? rackPositionById.get(deviceA.rackId) : undefined;
        const rackB = deviceB.rackId ? rackPositionById.get(deviceB.rackId) : undefined;
        const startX = rackA !== undefined ? rackA + SCENE_CONFIG.rackWidth - 22 : rackSlots[0];
        const endX = rackB !== undefined ? rackB + 22 : rackSlots[1];
        const cableY = SCENE_CONFIG.cableChannelY + ((Number(cable.label.length) + game.cables.indexOf(cable) * 4) % 12);
        const visual = getCableVisualState(game, cable);

        const cableGraphic = new Graphics();
        cableGraphic.moveTo(startX, cableY);
        cableGraphic.lineTo((startX + endX) / 2, cableY - 18);
        cableGraphic.lineTo(endX, cableY);
        cableGraphic.stroke({
          color: visual.color === 'red' ? 0xdc6a70 :
            visual.color === 'amber' ? 0xd6b678 :
            visual.color === 'green' ? 0x48cdb1 : 0x67b9d1,
          width: cable.status === 'up' ? 3 : 2,
          alpha: cable.status === 'up' ? 0.95 : 0.45,
        });
        cableGraphic.eventMode = 'static';
        cableGraphic.cursor = 'pointer';
        cableGraphic.on('pointertap', () => {
          if (toolMode === 'destroy' && onCableRemove) {
            if (window.confirm(`${cable.label} entfernen?`)) onCableRemove(cable.id);
          } else {
            setNotice(`Kabel ${cable.label}: ${cable.linkSpeedMbps >= 1000 ? cable.linkSpeedMbps / 1000 + ' Gbit/s' : cable.linkSpeedMbps + ' Mbit/s'}, ${cable.status}.`);
          }
        });
        world.addChild(cableGraphic);

        if (visual.active) {
          const phase = (game.tick + visual.pulseOffset) % 12;
          const pulseX = startX + ((endX - startX) * phase) / 12;
          const pulse = new Graphics();
          pulse.circle(pulseX, cableY - (phase > 6 ? 18 * (12 - phase) / 6 : 18 * phase / 6), 3);
          pulse.fill({ color: visual.color === 'green' ? 0xc4f6ec : 0x67b9d1 });
          world.addChild(pulse);
        }

        if (cable.status === 'broken' && assetsReady) {
          const sparkTexture = getAssetTexture('effect-spark');
          if (sparkTexture) {
            const spark = new Sprite(sparkTexture);
            spark.x = (startX + endX) / 2 - 12;
            spark.y = cableY - 28;
            spark.width = 24;
            spark.height = 24;
            world.addChild(spark);
          }
        }
      });
      world.addChild(rackGraphic);

      const rackName = new Text({
        text: rack.name,
        style: { fontFamily: 'monospace', fontSize: 13, fill: 0xdcecf3, fontWeight: '700' },
      });
      rackName.x = rackX + 18;
      rackName.y = SCENE_CONFIG.rackTop - 34;
      world.addChild(rackName);

      const mounted = game.devices.filter((device) => device.rackId === rack.id);
      mounted.forEach((device) => {
        const item = CATALOG[device.catalogId];
        if (!item || device.unitStart === undefined) return;
        const units = item.units;
        const bottomUnit = device.unitStart;
        const deviceHeight = Math.max(8, units * SCENE_CONFIG.unitHeight - 2);
        const deviceY = SCENE_CONFIG.rackTop + SCENE_CONFIG.rackHeight - 30 - (bottomUnit + units - 1) * SCENE_CONFIG.unitHeight;

        const deviceGraphic = new Graphics();
        deviceGraphic.roundRect(rackX + 22, deviceY, SCENE_CONFIG.rackWidth - 44, deviceHeight, 3);
        deviceGraphic.fill({
          color: device.status === 'online'
            ? (item.category === 'network' ? 0x1d5262 : item.category === 'storage' ? 0x4a4a67 : 0x253e50)
            : 0x3b3036,
        });
        deviceGraphic.stroke({
          color: device.id === game.selectedDeviceId ? 0x67dfc7 : 0x587080,
          width: device.id === game.selectedDeviceId ? 3 : 1,
        });

        const visual = getDeviceVisualState(game, device);
        if (assetsReady) {
          const assetKey = (item.assetKey ?? (
            item.category === 'network' ? 'switch' :
            item.category === 'router' ? 'router' :
            item.category === 'firewall' ? 'firewall' :
            item.category === 'storage' ? 'storage' :
            item.category === 'power' ? 'ups' :
            item.category === 'pdu' ? 'pdu' :
            item.category === 'cooling' ? 'cooling' : 'server-1u'
          )) as DatacenterAssetKey;
          const texture = getAssetTexture(assetKey);
          if (texture) {
            const sprite = new Sprite(texture);
            sprite.x = rackX + 18;
            sprite.y = deviceY;
            sprite.width = SCENE_CONFIG.rackWidth - 44;
            sprite.height = deviceHeight;
            sprite.alpha = device.status === 'online' ? 0.88 : 0.48;
            if (visual.warning) sprite.tint = visual.led === 'red' ? 0xffaaa8 : 0xffdda0;
            world.addChild(sprite);
          }
          const indicatorTexture = getAssetTexture(
            visual.led === 'green' ? 'indicator-green' :
            visual.led === 'amber' ? 'indicator-amber' : 'indicator-red',
          );
          if (indicatorTexture) {
            const indicator = new Sprite(indicatorTexture);
            indicator.x = rackX + SCENE_CONFIG.rackWidth - 38;
            indicator.y = deviceY + Math.max(2, (deviceHeight - 12) / 2);
            indicator.width = 12;
            indicator.height = 12;
            world.addChild(indicator);
          }
          if (visual.sparks) {
            const sparkTexture = getAssetTexture('effect-spark');
            if (sparkTexture) {
              const spark = new Sprite(sparkTexture);
              spark.x = rackX + SCENE_CONFIG.rackWidth - 54;
              spark.y = deviceY - 8;
              spark.width = 20;
              spark.height = 20;
              spark.alpha = (game.tick % 3) === 0 ? 1 : 0.35;
              world.addChild(spark);
            }
          }
        }

        if (item.category === 'server' || item.category === 'storage') {
          const fanCount = units >= 3 ? 3 : units >= 2 ? 2 : 1;
          for (let fan = 0; fan < fanCount; fan += 1) {
            const fanX = rackX + 28 + fan * 17;
            const fanY = deviceY + deviceHeight / 2;
            const angle = device.status === 'online'
              ? ((game.tick * (1 + device.load / 100) + fan * 37) % 360) * Math.PI / 180
              : 0;
            deviceGraphic.circle(fanX, fanY, 5);
            deviceGraphic.fill({ color: 0x0b141b });
            deviceGraphic.moveTo(fanX, fanY);
            deviceGraphic.lineTo(fanX + Math.cos(angle) * 4, fanY + Math.sin(angle) * 4);
            deviceGraphic.stroke({ color: 0x86a6b3, width: 1 });
          }
          if (item.category === 'server' && units >= 2) {
            for (let drive = 0; drive < 6; drive += 1) {
              const driveX = rackX + 72 + (drive % 3) * 18;
              const driveY = deviceY + 7 + Math.floor(drive / 3) * 10;
              deviceGraphic.roundRect(driveX, driveY, 12, 6, 1);
              deviceGraphic.fill({
                color: visual.activity >= 70
                  ? (game.tick % 4 === 0 ? 0x67dfc7 : 0x365a67)
                  : 0x365a67,
              });
            }
          }
          if (item.category === 'storage') {
            for (let drive = 0; drive < 12; drive += 1) {
              const driveX = rackX + 70 + (drive % 4) * 14;
              const driveY = deviceY + 6 + Math.floor(drive / 4) * (Math.max(10, deviceHeight / 4));
              deviceGraphic.roundRect(driveX, driveY, 10, 5, 1);
              deviceGraphic.fill({ color: game.tick % 8 === 0 ? 0x67dfc7 : 0x4b6675 });
            }
          }
        }

        if (item.category === 'network' || item.category === 'router' || item.category === 'firewall') {
          const portCount = Math.min(item.ports, 12);
          for (let port = 0; port < portCount; port += 1) {
            const portX = rackX + 28 + (port % 6) * 11;
            const portY = deviceY + 5 + Math.floor(port / 6) * 8;
            deviceGraphic.roundRect(portX, portY, 7, 5, 1);
            deviceGraphic.fill({
              color: device.status === 'online'
                ? ((game.tick + port) % 4 === 0 ? 0x67dfc7 : 0x2e7d73)
                : 0x59444b,
            });
          }
        }

        if (item.category === 'power' || item.category === 'pdu') {
          for (let socket = 0; socket < 4; socket += 1) {
            deviceGraphic.roundRect(rackX + 28 + socket * 14, deviceY + 5, 8, 6, 1);
            deviceGraphic.fill({ color: device.status === 'online' ? 0x58d8ac : 0x59444b });
          }
        }

        deviceGraphic.circle(rackX + SCENE_CONFIG.rackWidth - 32, deviceY + deviceHeight / 2, 3);
        deviceGraphic.fill({ color: device.status === 'online' ? 0x58d8ac : 0x9a5961 });

        deviceGraphic.eventMode = 'static';
        deviceGraphic.cursor = 'pointer';
        deviceGraphic.on('pointertap', () => {
          if (toolMode === 'power') {
            setDeviceStatus(device.id, device.status === 'online' ? 'offline' : 'online');
            setSelectedDevice(device.id);
          } else if (toolMode === 'destroy') {
            if (window.confirm(`${device.name} wirklich stilllegen?`)) decommissionDevice(device.id);
          } else if (toolMode === 'cable') {
            const firstFreePort = device.ports.find((port) => !port.connectedTo);
            if (!firstFreePort) {
              setNotice(`${device.name} hat keinen freien Port.`);
              return;
            }
            if (!cableStart) {
              setCableStart({ deviceId: device.id, portId: firstFreePort.id });
              setSelectedDevice(device.id);
              setNotice(`Kabelstart ${device.name}:${firstFreePort.name}. Zielgerät wählen.`);
            } else if (cableStart.deviceId !== device.id) {
              const connected = onCableConnect?.(
                cableStart.deviceId,
                cableStart.portId,
                device.id,
                firstFreePort.id,
                'cat5e',
                3,
                'Weltkabel',
              );
              if (connected) setCableStart(null);
              setSelectedDevice(device.id);
            } else {
              setNotice('Quelle und Ziel müssen verschiedene Geräte sein.');
            }
          } else {
            setSelectedDevice(device.id);
            setContextMenu(null);
            setNotice(`${device.name} ausgewählt.`);
          }
        });
        deviceGraphic.on('rightclick', (event) => {
          event.preventDefault();
          setContextMenu({
            x: event.clientX,
            y: event.clientY,
            deviceId: device.id,
          });
        });
        world.addChild(deviceGraphic);

        if (units >= 2 || deviceHeight > 18) {
          const label = new Text({
            text: `${item.units} HE · ${device.status === 'online' ? 'ONLINE' : 'OFFLINE'}`,
            style: { fontFamily: 'monospace', fontSize: 8, fill: 0xd8e7ed },
          });
          label.x = rackX + 70;
          label.y = deviceY + deviceHeight / 2 - 4;
          world.addChild(label);
        }
      });
    });

    const cableChannel = new Text({
      text: 'PHYSISCHER KABELKANAL',
      style: { fontFamily: 'monospace', fontSize: 10, fill: 0x55768a },
    });
    cableChannel.x = 108;
    cableChannel.y = 538;
    world.addChild(cableChannel);

    app.stage.scale.set(SCENE_CONFIG.defaultScale);
  }, [
    game,
    placeRack,
    setSelectedDevice,
    setNotice,
    placeDevice,
    assetsReady,
    toolMode,
    cableStart,
    onCableConnect,
    onCableRemove,
    setDeviceStatus,
    decommissionDevice,
  ]);

  const resetView = () => {
    const app = appRef.current;
    if (!app) return;
    app.stage.scale.set(SCENE_CONFIG.defaultScale);
    app.stage.position.set(0, 0);
  };

  const zoom = (delta: number) => {
    const app = appRef.current;
    if (!app) return;
    const current = app.stage.scale.x;
    const next = Math.max(SCENE_CONFIG.minScale, Math.min(SCENE_CONFIG.maxScale, current + delta));
    app.stage.scale.set(next);
  };

  return (
    <div className="world-shell">
      <div className="world-toolbar">
        <button type="button" onClick={() => zoom(0.1)} title="Mit Mausrad oder + vergrößern">＋</button>
        <button type="button" onClick={() => zoom(-0.1)} title="Mit Mausrad oder − verkleinern">−</button>
        <button type="button" onClick={resetView} title="Kameraposition zurücksetzen">Ansicht</button>
      </div>
      <div
        className="pixi-host side-view"
        ref={hostRef}
        aria-label="Rechenzentrum-Seitenansicht"
        onWheel={(event) => {
          event.preventDefault();
          zoom(event.deltaY > 0 ? -0.08 : 0.08);
        }}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const app = appRef.current;
          if (!app) return;
          panRef.current = {
            x: app.stage.position.x,
            y: app.stage.position.y,
            startX: event.clientX,
            startY: event.clientY,
          };
        }}
        onPointerMove={(event) => {
          const app = appRef.current;
          if (!app || !panRef.current) return;
          app.stage.position.set(
            panRef.current.x + event.clientX - panRef.current.startX,
            panRef.current.y + event.clientY - panRef.current.startY,
          );
        }}
        onPointerUp={() => { panRef.current = null; }}
        onPointerLeave={() => { panRef.current = null; }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const inventoryId = event.dataTransfer.getData('text/catalog-id');
          if (!inventoryId) return;
          const rack = game.devices.find((device) => CATALOG[device.catalogId]?.category === 'rack');
          const item = CATALOG[inventoryId];
          if (!rack || !item) return;
          for (let unit = 1; unit <= 42 - item.units + 1; unit += 1) {
            const error = canPlaceInRack(game, rack.id, inventoryId, unit);
            if (!error) {
              placeDevice(inventoryId, rack.id, unit);
              setContextMenu(null);
              return;
            }
          }
          setNotice('Keine freie zusammenhängende HE-Position für dieses Gerät.');
        }}
      >
        {contextMenu && (
          <div
            className="world-context-menu"
            style={{ left: contextMenu.x - (hostRef.current?.getBoundingClientRect().left ?? 0), top: contextMenu.y - (hostRef.current?.getBoundingClientRect().top ?? 0) }}
          >
            {contextMenu.deviceId && (() => {
              const device = game.devices.find((entry) => entry.id === contextMenu.deviceId);
              if (!device) return null;
              const rack = CATALOG[device.catalogId]?.category === 'rack';
              return (
                <>
                  <button type="button" onClick={() => { setSelectedDevice(device.id); setContextMenu(null); }}>Auswählen</button>
                  {rack ? (
                    <>
                      <button type="button" onClick={() => {
                        const name = window.prompt('Neuer Gestellname', device.name);
                        if (name) renameRack(device.id, name);
                        setContextMenu(null);
                      }}>Gestell umbenennen</button>
                      <button type="button" onClick={() => {
                        moveRack(device.id, Math.min(11, (device.rackX ?? 0) + 1), device.rackY ?? 0);
                        setContextMenu(null);
                      }}>Gestell nach rechts bewegen</button>
                      <button type="button" onClick={() => {
                        if (window.confirm(`${device.name} wirklich entfernen?`)) decommissionDevice(device.id);
                        setContextMenu(null);
                      }}>Gestell entfernen</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => { restartDevice(device.id); setContextMenu(null); }}>Neu starten</button>
                      <button type="button" onClick={() => { repairDevice(device.id); setContextMenu(null); }}>Reparieren</button>
                      <button type="button" onClick={() => {
                        const name = window.prompt('Neuer Gerätename', device.name);
                        if (name) renameDevice(device.id, name);
                        setContextMenu(null);
                      }}>Umbenennen</button>
                      <button type="button" onClick={() => { configureDevice(device.id); setContextMenu(null); }}>Konfigurieren</button>
                      <button type="button" onClick={() => {
                        if (window.confirm(`${device.name} wirklich stilllegen?`)) decommissionDevice(device.id);
                        setContextMenu(null);
                      }}>Stilllegen</button>
                    </>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
