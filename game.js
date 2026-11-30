
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const canvas = $("worldCanvas");
  const ctx = canvas.getContext("2d");

  const W = 28;
  const H = 22;
  const TW = 64;
  const TH = 32;

  const terrainColors = {
    grass: "#65b95a",
    sand: "#d8c17a",
    water: "#318fd0",
    mountain: "#8c929d",
    forest: "#397f48",
    path: "#b79b70"
  };

  const objectIcons = {
    tree: "🌳",
    house: "🏠",
    farm: "🌾",
    person: "🧑",
    cow: "🐄"
  };

  let map = [];
  let objects = [];
  let currentTool = "grass";
  let camera = { x: 0, y: 0 };
  let zoom = 1;
  let isDrawing = false;
  let isPanning = false;
  let lastPointer = { x: 0, y: 0 };
  let spaceDown = false;
  let paused = false;
  let speed = 1;
  let day = 1;
  let coins = 1000;
  let wood = 500;
  let gems = 100;
  let happiness = 100;
  let weather = "Słonecznie";
  let season = "Wiosna";
  let selected = null;
  let worldName = "Nowy Świat";
  let undoStack = [];
  let redoStack = [];
  let tutorialStep = 0;
  let notificationTimer;

  const tutorialSteps = [
    {
      title: "Witaj w PIXEL WORLD!",
      message: "Hej! Jestem Piotrek. 👋 Witaj w Twoim własnym świecie! Tutaj możesz tworzyć całe krainy, budować miasta i decydować o życiu mieszkańców."
    },
    {
      title: "Stwórz własny teren",
      message: "Po lewej znajdziesz narzędzia do edycji mapy. Wybierz trawę, piasek, góry lub las, a następnie klikaj albo przeciągaj po mapie. Możesz całkowicie zmienić krajobraz!"
    },
    {
      title: "Woda i rzeki",
      message: "Wybierz narzędzie Woda i narysuj własną rzekę. Przeciągnij myszką po kolejnych polach. Możesz stworzyć jezioro, zatokę albo krętą rzekę."
    },
    {
      title: "Buduj i zaludniaj",
      message: "Wybierz dom, farmę, drzewo, mieszkańca lub zwierzę. Kliknij na mapie, żeby umieścić obiekt. Zacznij tworzyć swoją pierwszą osadę!"
    },
    {
      title: "Twój świat, Twoje zasady!",
      message: "Możesz przesuwać i przybliżać mapę, zapisywać swoje światy oraz wracać do nich później. To dopiero początek naszej przygody. Powodzenia!"
    }
  ];

  function createTile(terrain = "grass") {
    return { terrain, object: null };
  }

  function createEmptyMap() {
    map = Array.from({ length: H }, () =>
      Array.from({ length: W }, () => createTile())
    );
    objects = [];
    day = 1;
    selected = null;
    updateStats();
    render();
  }

  function generateWorld() {
    createEmptyMap();

    // Losowe ukształtowanie terenu
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const r = Math.random();

        if (r < 0.07) map[y][x].terrain = "sand";
        else if (r < 0.12) map[y][x].terrain = "forest";
        else if (r < 0.16) map[y][x].terrain = "mountain";
      }
    }

    // Rzeka wijąca się przez mapę
    let riverX = Math.floor(W * 0.25);

    for (let y = 0; y < H; y++) {
      riverX += Math.floor(Math.random() * 3) - 1;
      riverX = Math.max(2, Math.min(W - 3, riverX));

      for (let offset = -1; offset <= 1; offset++) {
        const x = riverX + offset;
        if (map[y][x]) map[y][x].terrain = "water";
      }
    }

    // Drobne jeziorka
    for (let i = 0; i < 4; i++) {
      const cx = Math.floor(Math.random() * W);
      const cy = Math.floor(Math.random() * H);

      for (let y = -1; y <= 1; y++) {
        for (let x = -1; x <= 1; x++) {
          if (map[cy + y]?.[cx + x] && Math.random() > 0.2) {
            map[cy + y][cx + x].terrain = "water";
          }
        }
      }
    }

    // Początkowa osada
    const cx = Math.floor(W * 0.65);
    const cy = Math.floor(H * 0.5);

    placeObject("house", cx, cy, false);
    placeObject("farm", cx + 2, cy, false);
    placeObject("person", cx - 1, cy + 1, false);
    placeObject("tree", cx + 3, cy + 2, false);
    placeObject("cow", cx + 1, cy + 2, false);

    notify("Twój nowy świat został wygenerowany!");
    updateStats();
    render();
  }

  function placeObject(type, x, y, record = true) {
    if (!map[y]?.[x]) return;

    if (map[y][x].terrain === "water" ||
        map[y][x].terrain === "mountain") {
      notify("Nie możesz postawić tutaj obiektu!");
      return;
    }

    if (map[y][x].object) {
      notify("To pole jest już zajęte.");
      return;
    }

    if (record) saveHistory();

    const names = [
      "Jan Kowalski", "Anna Nowak", "Piotr Zieliński",
      "Maria Wiśniewska", "Adam Wójcik", "Kasia Lewandowska"
    ];

    const object = {
      id: Date.now() + Math.random(),
      type,
      x,
      y,
      name: type === "person"
        ? names[Math.floor(Math.random() * names.length)]
        : null,
      age: type === "person"
        ? 18 + Math.floor(Math.random() * 50)
        : null,
      happiness: 70 + Math.floor(Math.random() * 31)
    };

    map[y][x].object = object.id;
    objects.push(object);

    if (type === "house") coins = Math.max(0, coins - 50);
    if (type === "farm") coins = Math.max(0, coins - 35);
    if (type === "tree") wood += 2;

    updateStats();
    render();
  }

  function removeObject(x, y) {
    if (!map[y]?.[x]) return;

    const id = map[y][x].object;
    if (!id) return;

    objects = objects.filter(o => o.id !== id);
    map[y][x].object = null;
    updateStats();
  }

  function saveHistory() {
    undoStack.push(JSON.stringify({ map, objects, coins, wood, gems }));
    if (undoStack.length > 30) undoStack.shift();
    redoStack = [];
  }

  function undo() {
    if (!undoStack.length) return notify("Nie ma czego cofnąć.");

    redoStack.push(JSON.stringify({ map, objects, coins, wood, gems }));
    restoreSnapshot(undoStack.pop());
    notify("Cofnięto ostatnią zmianę.");
  }

  function redo() {
    if (!redoStack.length) return notify("Nie ma czego ponowić.");

    undoStack.push(JSON.stringify({ map, objects, coins, wood, gems }));
    restoreSnapshot(redoStack.pop());
    notify("Ponowiono zmianę.");
  }

  function restoreSnapshot(snapshot) {
    const data = JSON.parse(snapshot);
    map = data.map;
    objects = data.objects;
    coins = data.coins;
    wood = data.wood;
    gems = data.gems;
    updateStats();
    render();
  }

  function saveWorld() {
    const data = {
      version: 1,
      worldName,
      map,
      objects,
      day,
      coins,
      wood,
      gems,
      happiness,
      weather,
      season,
      camera,
      zoom
    };

    try {
      localStorage.setItem("pixelWorldSave", JSON.stringify(data));
      notify("Świat został zapisany! 💾");
    } catch (error) {
      notify("Nie udało się zapisać świata.");
    }
  }

  function loadWorld() {
    try {
      const raw = localStorage.getItem("pixelWorldSave");
      if (!raw) {
        notify("Nie znaleziono zapisanego świata.");
        return false;
      }

      const data = JSON.parse(raw);

      if (!Array.isArray(data.map) ||
          data.map.length !== H ||
          data.map.some(row => !Array.isArray(row) || row.length !== W)) {
        notify("Zapis świata ma nieprawidłowy format.");
        return false;
      }

      map = data.map;
      objects = data.objects || [];
      worldName = data.worldName || "Nowy Świat";
      day = data.day || 1;
      coins = data.coins ?? 1000;
      wood = data.wood ?? 500;
      gems = data.gems ?? 100;
      happiness = data.happiness ?? 100;
      weather = data.weather || "Słonecznie";
      season = data.season || "Wiosna";
      camera = data.camera || { x: 0, y: 0 };
      zoom = data.zoom || 1;

      $("worldNameInput").value = worldName;
      updateStats();
      render();
      notify("Wczytano zapisany świat!");
      return true;
    } catch (error) {
      notify("Nie udało się odczytać zapisu.");
      return false;
    }
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  function tilePosition(x, y) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    return {
      x: width / 2 + camera.x + (x - y) * TW / 2 * zoom,
      y: height / 2 + camera.y + (x + y) * TH / 2 * zoom
    };
  }

  function screenToTile(sx, sy) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    const dx = (sx - width / 2 - camera.x) / zoom;
    const dy = (sy - height / 2 - camera.y) / zoom;

    const sum = dy / (TH / 2);
    const diff = dx / (TW / 2);

    return {
      x: Math.round((sum + diff) / 2),
      y: Math.round((sum - diff) / 2)
    };
  }

  function drawTile(x, y) {
    const tile = map[y]?.[x];
    if (!tile) return;

    const p = tilePosition(x, y);
    const w = TW * zoom;
    const h = TH * zoom;

    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h / 2);
    ctx.lineTo(p.x + w / 2, p.y);
    ctx.lineTo(p.x, p.y + h / 2);
    ctx.lineTo(p.x - w / 2, p.y);
    ctx.closePath();

    ctx.fillStyle = terrainColors[tile.terrain] || terrainColors.grass;
    ctx.fill();

    ctx.strokeStyle = "rgba(25,65,49,0.22)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    if (tile.terrain === "water") {
      ctx.fillStyle = "rgba(150,225,255,0.18)";
      ctx.fillRect(p.x - 3 * zoom, p.y - 2 * zoom, 12 * zoom, 2 * zoom);
    }

    if (tile.terrain === "mountain") {
      ctx.fillStyle = "#c8d0d6";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 12 * zoom);
      ctx.lineTo(p.x + 10 * zoom, p.y);
      ctx.lineTo(p.x - 10 * zoom, p.y);
      ctx.fill();
    }

    if (tile.terrain === "forest") {
      ctx.fillStyle = "#2e693f";
      ctx.beginPath();
      ctx.arc(p.x, p.y - 3 * zoom, 7 * zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tile.object) {
      const obj = objects.find(o => o.id === tile.object);
      if (obj) drawObject(obj, p);
    }

    if (selected && selected.x === x && selected.y === y) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h / 2);
      ctx.lineTo(p.x + w / 2, p.y);
      ctx.lineTo(p.x, p.y + h / 2);
      ctx.lineTo(p.x - w / 2, p.y);
      ctx.closePath();
      ctx.strokeStyle = "#fff36a";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  function drawObject(obj, p) {
    const icon = objectIcons[obj.type];
    if (!icon) return;

    ctx.font = `${Math.max(14, 24 * zoom)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    let yOffset = -12 * zoom;

    if (obj.type === "house") yOffset = -15 * zoom;
    if (obj.type === "tree") yOffset = -18 * zoom;

    ctx.fillText(icon, p.x, p.y + yOffset);
  }

  function render() {
    if (!canvas.clientWidth) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    ctx.clearRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#83b8d5");
    gradient.addColorStop(1, "#b9d8c2");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Rysowanie mapy od najdalszego pola
    for (let sum = 0; sum < W + H - 1; sum++) {
      for (let y = 0; y < H; y++) {
        const x = sum - y;
        if (x >= 0 && x < W) drawTile(x, y);
      }
    }

    // Ramka mapy nie jest blokowana przez panel interfejsu
  }

  function paintAt(x, y) {
    if (!map[y]?.[x]) return;

    const tile = map[y][x];

    if (currentTool === "tree" ||
        currentTool === "house" ||
        currentTool === "farm" ||
        currentTool === "person" ||
        currentTool === "cow") {
      if (!tile.object) placeObject(currentTool, x, y);
      return;
    }

    if (currentTool === "erase") {
      if (tile.object) {
        saveHistory();
        removeObject(x, y);
      } else {
        saveHistory();
        tile.terrain = "grass";
      }
      render();
      return;
    }

    if (tile.terrain !== currentTool) {
      saveHistory();
      tile.terrain = currentTool;
      render();
    }
  }

  function handlePointerDown(event) {
    const rect = canvas.getBoundingClientRect();

    lastPointer = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };

    if (event.button === 1 || event.button === 2 || spaceDown) {
      isPanning = true;
      canvas.setPointerCapture(event.pointerId);
      return;
    }

    const tile = screenToTile(lastPointer.x, lastPointer.y);

    if (event.button === 0) {
      selected = tile;
      isDrawing = true;
      paintAt(tile.x, tile.y);
      updateSelected();
      canvas.setPointerCapture(event.pointerId);
    }
  }

  function handlePointerMove(event) {
    const rect = canvas.getBoundingClientRect();

    const point = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };

    if (isPanning) {
      camera.x += point.x - lastPointer.x;
      camera.y += point.y - lastPointer.y;
      lastPointer = point;
      render();
      return;
    }

    if (isDrawing) {
      const tile = screenToTile(point.x, point.y);
      paintAt(tile.x, tile.y);
    }

    lastPointer = point;
  }

  function handlePointerUp() {
    isDrawing = false;
    isPanning = false;
  }

  function zoomAt(direction) {
    zoom = Math.max(0.45, Math.min(2, zoom + direction));
    render();
  }

  function updateSelected() {
    if (!selected || !map[selected.y]?.[selected.x]) return;

    const tile = map[selected.y][selected.x];
    const obj = objects.find(o => o.id === tile.object);

    let content = `Pozycja: ${selected.x + 1}, ${selected.y + 1}<br>`;
    content += `Teren: ${tile.terrain}<br>`;

    if (obj) {
      content += `<br><b>${objectIcons[obj.type]} ${obj.type}</b>`;

      if (obj.type === "person") {
        content += `<br>Imię: ${obj.name}`;
        content += `<br>Wiek: ${obj.age}`;
        content += `<br>Szczęście: ${obj.happiness}%`;
      }
    } else {
      content += "<br>Puste pole";
    }

    $("selectedInfo").innerHTML = content;
    render();
  }

  function updateStats() {
    const count = type => objects.filter(o => o.type === type).length;

    const people = count("person");
    const buildings = count("house") + count("farm");
    const trees = count("tree");
    const animals = count("cow");

    const water = map.flat().filter(t => t.terrain === "water").length;

    $("coins").textContent = coins;
    $("wood").textContent = wood;
    $("gems").textContent = gems;
    $("population").textContent = people;

    $("statPeople").textContent = people;
    $("statBuildings").textContent = buildings;
    $("statTrees").textContent = trees;
    $("statAnimals").textContent = animals;
    $("statWater").textContent = water;

    $("dayCount").textContent = day;
    $("worldDay").textContent = `☀️ Dzień ${day}`;
    $("season").textContent = season;
    $("weatherInfo").textContent = weather;
    $("weather").textContent = `☀️ ${weather}`;
    $("happiness").textContent = happiness + "%";

    $("worldNameInput").value = worldName;
  }

  function notify(message) {
    const el = $("notification");
    el.textContent = message;
    el.classList.add("show");

    clearTimeout(notificationTimer);
    notificationTimer = setTimeout(() => {
      el.classList.remove("show");
    }, 2300);
  }

  function drawGuideAvatar() {
    const avatar = $("guideAvatar");
    const a = avatar.getContext("2d");

    a.clearRect(0, 0, 128, 160);

    const pixel = (x, y, w, h, color) => {
      a.fillStyle = color;
      a.fillRect(x, y, w, h);
    };

    // Cień
    pixel(24, 145, 80, 7, "#111b31");

    // Buty
    pixel(30, 133, 27, 13, "#e5e5e5");
    pixel(72, 133, 27, 13, "#e5e5e5");
    pixel(27, 143, 33, 5, "#30313b");
    pixel(69, 143, 33, 5, "#30313b");

    // Spodnie
    pixel(35, 91, 24, 47, "#202632");
    pixel(69, 91, 24, 47, "#202632");
    pixel(35, 117, 24, 6, "#343a48");
    pixel(69, 117, 24, 6, "#343a48");

    // Ręce
    pixel(23, 58, 12, 38, "#e7a47e");
    pixel(94, 58, 12, 38, "#e7a47e");

    // Bluza
    pixel(32, 54, 65, 53, "#4b4d59");
    pixel(40, 58, 49, 48, "#373a47");
    pixel(46, 60, 6, 14, "#20222d");
    pixel(77, 60, 6, 14, "#20222d");

    // Szyja
    pixel(53, 44, 24, 16, "#edb28c");

    // Twarz
    pixel(38, 17, 54, 42, "#f0b994");
    pixel(31, 28, 8, 22, "#e3a47e");
    pixel(91, 28, 8, 22, "#e3a47e");

    // Uszy
    pixel(29, 32, 10, 12, "#e5a984");
    pixel(91, 32, 10, 12, "#e5a984");

    // Włosy
    pixel(34, 13, 61, 13, "#513323");
    pixel(29, 18, 68, 11, "#593a28");
    pixel(33, 8, 17, 10, "#593a28");
    pixel(51, 4, 17, 12, "#67432d");
    pixel(67, 8, 20, 10, "#523322");
    pixel(81, 13, 14, 10, "#4a3024");
    pixel(38, 21, 13, 7, "#684630");
    pixel(57, 19, 14, 8, "#714a31");
    pixel(77, 20, 12, 6, "#5d3b29");

    // Oczy
    pixel(45, 34, 7, 5, "#44312b");
    pixel(75, 34, 7, 5, "#44312b");
    pixel(47, 35, 3, 3, "#eaf2f8");
    pixel(77, 35, 3, 3, "#eaf2f8");

    // Brwi
    pixel(44, 29, 12, 3, "#523426");
    pixel(73, 29, 12, 3, "#523426");

    // Nos
    pixel(61, 37, 5, 8, "#d18c6b");

    // Usta
    pixel(55, 49, 18, 3, "#a85c5b");
  }

  function startTutorial() {
    tutorialStep = 0;
    showTutorialStep();
    $("tutorialOverlay").classList.remove("hidden");
    drawGuideAvatar();
  }

  function showTutorialStep() {
    const step = tutorialSteps[tutorialStep];

    $("tutorialTitle").textContent = step.title;
    $("tutorialMessage").textContent = step.message;
    $("tutorialProgress").textContent =
      `Krok ${tutorialStep + 1} z ${tutorialSteps.length}`;

    $("tutorialNext").textContent =
      tutorialStep === tutorialSteps.length - 1
        ? "Zaczynamy! 🚀"
        : "Dalej ➜";
  }

  function nextTutorial() {
    if (tutorialStep < tutorialSteps.length - 1) {
      tutorialStep++;
      showTutorialStep();
    } else {
      closeTutorial();
      notify("Miłej zabawy w PIXEL WORLD!");
    }
  }

  function closeTutorial() {
    $("tutorialOverlay").classList.add("hidden");
  }

  function setTool(tool) {
    currentTool = tool;

    document.querySelectorAll(".tool").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.tool === tool
      );
    });

    notify(`Wybrano narzędzie: ${tool}`);
  }

  function newGame(random) {
    worldName = random ? "Nowa Kraina" : "Mój Świat";
    $("worldNameInput").value = worldName;

    camera = { x: 0, y: 0 };
    zoom = 1;
    undoStack = [];
    redoStack = [];

    if (random) generateWorld();
    else createEmptyMap();

    $("startScreen").classList.add("hidden");
    $("gameScreen").classList.remove("hidden");

    requestAnimationFrame(resizeCanvas);
    updateStats();

    if ($("tutorialChoice").checked) startTutorial();
  }

  // MENU STARTOWE

  $("newWorldBtn").addEventListener("click", () => newGame(true));
  $("emptyWorldBtn").addEventListener("click", () => newGame(false));

  $("loadWorldBtn").addEventListener("click", () => {
    if (loadWorld()) {
      $("startScreen").classList.add("hidden");
      $("gameScreen").classList.remove("hidden");
      requestAnimationFrame(resizeCanvas);
      if ($("tutorialChoice").checked) startTutorial();
    }
  });

  // NARZĘDZIA

  document.querySelectorAll(".tool").forEach(button => {
    button.addEventListener("click", () => {
      setTool(button.dataset.tool);
    });
  });

  // OBSŁUGA MAPY

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);

  canvas.addEventListener("contextmenu", event => event.preventDefault());

  window.addEventListener("keydown", event => {
    if (event.code === "Space") {
      spaceDown = true;
      event.preventDefault();
    }

    if (event.ctrlKey && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
    }

    if (event.ctrlKey && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
    }
  });

  window.addEventListener("keyup", event => {
    if (event.code === "Space") spaceDown = false;
  });

  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 0.1 : -0.1);
  }, { passive: false });

  $("zoomIn").addEventListener("click", () => zoomAt(0.15));
  $("zoomOut").addEventListener("click", () => zoomAt(-0.15));

  $("centerMap").addEventListener("click", () => {
    camera = { x: 0, y: 0 };
    zoom = 1;
    render();
  });

  // ZAPIS I HISTORIA

  $("saveBtn").addEventListener("click", saveWorld);
  $("undoBtn").addEventListener("click", undo);
  $("redoBtn").addEventListener("click", redo);

  $("exitBtn").addEventListener("click", () => {
    saveWorld();
    $("gameScreen").classList.add("hidden");
    $("startScreen").classList.remove("hidden");
  });

  // NAZWA ŚWIATA

  $("worldNameInput").addEventListener("change", event => {
    worldName = event.target.value.trim() || "Nowy Świat";
    $("worldName").textContent = worldName;
  });

  const originalUpdateStats = updateStats;
  updateStats = function() {
    originalUpdateStats();
    $("worldName").textContent = worldName;
  };

  // SYMULACJA

  function advanceDay() {
    if (paused) return;

    day++;

    const people = objects.filter(o => o.type === "person");

    if (people.length) {
      coins += people.length * 5;
      wood += Math.max(1, objects.filter(o => o.type === "tree").length);
    }

    const seasons = ["Wiosna", "Lato", "Jesień", "Zima"];
    season = seasons[Math.floor((day - 1) / 7) % 4];

    const weatherTypes = [
      "Słonecznie",
      "Pochmurno",
      "Deszczowo",
      "Wietrznie"
    ];

    weather = weatherTypes[Math.floor(Math.random() * weatherTypes.length)];

    if (people.length) {
      happiness = Math.max(0, Math.min(100, happiness + (Math.random() * 4 - 1)));
    }

    updateStats();
    render();
  }

  setInterval(() => {
    for (let i = 0; i < speed; i++) advanceDay();
  }, 20000);

  $("pauseBtn").addEventListener("click", () => {
    paused = !paused;
    $("pauseBtn").textContent = paused ? "▶ Wznów" : "⏸ Pauza";
  });

  $("speedBtn").addEventListener("click", () => {
    speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
    $("speedBtn").textContent = `⏩ x${speed}`;
  });

  // SAMOUCZEK

  $("tutorialBtn").addEventListener("click", startTutorial);
  $("tutorialNext").addEventListener("click", nextTutorial);
  $("tutorialSkip").addEventListener("click", closeTutorial);
  $("tutorialClose").addEventListener("click", closeTutorial);

  // USTAWIENIA

  $("settingsBtn").addEventListener("click", () => {
    $("settingsModal").classList.remove("hidden");
  });

  $("settingsClose").addEventListener("click", () => {
    $("settingsModal").classList.add("hidden");
  });

  $("settingsDone").addEventListener("click", () => {
    speed = Number($("simulationSpeed").value);
    $("speedBtn").textContent = `⏩ x${speed}`;
    $("settingsModal").classList.add("hidden");
    notify("Ustawienia zostały zapisane.");
  });

  // INICJALIZACJA

  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  drawGuideAvatar();

})();
