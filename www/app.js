(() => {
  "use strict";

  const video = document.getElementById("cameraVideo");
  const overlay = document.getElementById("stampOverlay");
  const gpsStatus = document.getElementById("gpsStatus");
  const renderCanvas = document.getElementById("renderCanvas");
  const toastMsg = document.getElementById("toastMsg");

  const shutterBtn = document.getElementById("shutterBtn");
  const switchCamBtn = document.getElementById("switchCamBtn");
  const editBtn = document.getElementById("editBtn");
  const editModal = document.getElementById("editModal");
  const editForm = document.getElementById("editForm");
  const cancelEditBtn = document.getElementById("cancelEditBtn");

  let facingMode = "environment";
  let currentStyle = "split";
  let lastGeoLookup = 0;
  let overlayTimer = null;

  const state = {
    lat: null,
    lon: null,
    area: "",
    city: "",
    stateName: "",
    country: "",
    pincode: "",
    temp: null
  };

  const SVG_PIN = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z"/><circle cx="12" cy="9" r="2.5"/></svg>';
  const SVG_GPS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
  const SVG_CAL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
  const SVG_TEMP = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0Z"/></svg>';

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    toastMsg.textContent = msg;
    toastMsg.classList.remove("hidden");
    setTimeout(() => toastMsg.classList.add("hidden"), 2200);
  }

  function formatCoord(lat, lon) {
    if (lat === null || lon === null) return "GPS pending...";
    const ns = lat >= 0 ? "N" : "S";
    const ew = lon >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
  }

  function getClock() {
    const now = new Date();
    const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
    const day = String(now.getDate()).padStart(2, "0");
    const month = months[now.getMonth()];
    const year = now.getFullYear();
    const h24 = now.getHours();
    const h12 = h24 % 12 || 12;
    const min = String(now.getMinutes()).padStart(2, "0");
    const ampm = h24 >= 12 ? "PM" : "AM";
    return {
      date: `${day} ${month} ${year}`,
      time24: `${String(h24).padStart(2, "0")}:${min}`,
      time12: `${String(h12).padStart(2, "0")}:${min} ${ampm}`,
      ampm
    };
  }

  function buildAddressLine() {
    const parts = [state.area, state.city, state.stateName].filter(Boolean);
    const base = parts.join(", ");
    return state.pincode ? `${base} ${state.pincode}`.trim() : base;
  }

  function renderOverlay() {
    const clock = getClock();
    const coordText = formatCoord(state.lat, state.lon);
    const addrText = buildAddressLine() || "Resolving location...";
    const cityState = [state.city, state.stateName].filter(Boolean).join(", ") || "LOCATING...";
    const tempText = state.temp !== null ? `${state.temp}°C` : "";

    overlay.className = `stamp-overlay style-${currentStyle}`;

    if (currentStyle === "split") {
      overlay.innerHTML = `
        <div class="stamp-box stamp-main">
          <div class="stamp-row">${SVG_GPS}<span>GPS: ${esc(coordText)}</span></div>
          <div class="stamp-row">${SVG_PIN}<span>${esc(addrText)}</span></div>
        </div>
        <div class="stamp-box stamp-time">
          <div><span class="time-big">${esc(clock.time24)}</span><span class="time-ampm">${esc(clock.ampm)}</span></div>
          <div class="date-sub">${SVG_CAL}<span>${esc(clock.date)}</span></div>
        </div>`;
      return;
    }

    if (currentStyle === "map") {
      overlay.innerHTML = `
        <div class="stamp-box stamp-card">
          <div class="map-thumb"><span class="geo-dot"></span></div>
          <div>
            <div class="card-title">${esc(cityState)}</div>
            <div class="card-sub">${esc(state.country || "")}</div>
            <div class="stamp-row">${esc(state.area || "Resolving area...")}</div>
            <div class="stamp-row">Lat/Lon: ${esc(coordText)}</div>
            <div class="stamp-row">${esc(clock.date)} • ${esc(clock.time12)}</div>
          </div>
        </div>`;
      return;
    }

    if (currentStyle === "radar") {
      overlay.innerHTML = `
        <div class="stamp-box stamp-card">
          <div class="radar-ring">
            <span class="geo-dot"></span>
            <span class="radar-label">${esc(state.city || "GPS")}</span>
          </div>
          <div style="flex:1;min-width:0;">
            <div class="card-title">${esc(cityState)}</div>
            <div class="verified-line">
              <span>${esc(state.country || "LIVE")}</span>
              <span class="rule"></span>
              <span>GEOTAGGED</span>
            </div>
            <div class="stamp-row">${SVG_PIN}<span>${esc(addrText)}</span></div>
            <div class="stamp-row">${SVG_GPS}<span>${esc(coordText)}</span></div>
            <div class="meta-foot">
              <div class="stamp-row">${SVG_CAL}<span>${esc(clock.date)} • ${esc(clock.time12)}</span></div>
              ${tempText ? `<div class="stamp-row">${SVG_TEMP}<span>${esc(tempText)}</span></div>` : ""}
            </div>
          </div>
        </div>`;
      return;
    }

    overlay.innerHTML = `
      <div class="stamp-box stamp-bar">
        <div class="stamp-row">${SVG_PIN}<span>${esc(addrText)}</span></div>
        <div class="stamp-row">${SVG_GPS}<span>${esc(coordText)}</span></div>
        <div class="stamp-row">${SVG_CAL}<span>${esc(clock.date)} • ${esc(clock.time12)}</span></div>
      </div>`;
  }

  async function fetchContext(lat, lon) {
    const now = Date.now();
    if (now - lastGeoLookup < 30000) return;
    lastGeoLookup = now;

    try {
      const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
      const geoRes = await fetch(geoUrl, { headers: { "Accept": "application/json" } });
      if (geoRes.ok) {
        const json = await geoRes.json();
        const a = json.address || {};
        state.area = [a.road, a.suburb || a.neighbourhood].filter(Boolean).join(", ");
        state.city = (a.city || a.town || a.village || a.county || "").toUpperCase();
        state.stateName = (a.state || "").toUpperCase();
        state.country = (a.country || "").toUpperCase();
        state.pincode = a.postcode || "";
      }
    } catch (_) {}

    try {
      const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current_weather=true`;
      const wxRes = await fetch(wxUrl);
      if (wxRes.ok) {
        const wx = await wxRes.json();
        if (wx.current_weather && typeof wx.current_weather.temperature === "number") {
          state.temp = Math.round(wx.current_weather.temperature);
        }
      }
    } catch (_) {}

    renderOverlay();
  }

  function startGps() {
    if (!("geolocation" in navigator)) {
      gpsStatus.textContent = "GPS unavailable";
      return;
    }

    navigator.geolocation.watchPosition(
      (pos) => {
        state.lat = pos.coords.latitude;
        state.lon = pos.coords.longitude;
        gpsStatus.textContent = `GPS ±${Math.round(pos.coords.accuracy)}m`;
        renderOverlay();
        fetchContext(state.lat, state.lon);
      },
      () => {
        gpsStatus.textContent = "Grant Location permission";
        renderOverlay();
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  }

  function stopCamera() {
    if (video.srcObject) {
      video.srcObject.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
  }

  async function startCamera() {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 3840 },
          height: { ideal: 2160 }
        },
        audio: false
      });
      video.srcObject = stream;
    } catch (_) {
      gpsStatus.textContent = "Grant Camera permission";
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function burnStampOnCanvas(ctx, w, h) {
    const scale = Math.max(w, h) / 1440;
    const clock = getClock();
    const coordText = formatCoord(state.lat, state.lon);
    const addrText = buildAddressLine() || "GPS Location";
    const cityState = [state.city, state.stateName].filter(Boolean).join(", ") || "GPS SHOT";

    const pad = 36 * scale;
    const boxH = 175 * scale;
    const y = h - boxH - pad;

    ctx.save();
    if (currentStyle === "split") {
      const rightW = 280 * scale;
      const rightX = w - rightW - pad;
      const leftW = Math.min(720 * scale, rightX - pad - (16 * scale));
      const leftX = Math.max(pad, rightX - leftW - (16 * scale));

      roundRectPath(ctx, leftX, y, leftW, boxH, 22 * scale);
      ctx.fillStyle = "rgba(24, 24, 26, 0.78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2 * scale;
      ctx.stroke();

      roundRectPath(ctx, rightX, y, rightW, boxH, 22 * scale);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = `600 ${26 * scale}px sans-serif`;
      ctx.fillText(`GPS: ${coordText}`, leftX + 24 * scale, y + 64 * scale);
      ctx.font = `400 ${24 * scale}px sans-serif`;
      ctx.fillText(addrText.slice(0, 56), leftX + 24 * scale, y + 124 * scale);

      ctx.font = `700 ${52 * scale}px sans-serif`;
      ctx.fillText(clock.time24, rightX + 24 * scale, y + 78 * scale);
      ctx.font = `600 ${22 * scale}px sans-serif`;
      ctx.fillText(`${clock.ampm}  •  ${clock.date}`, rightX + 24 * scale, y + 132 * scale);
    } else {
      const cardW = Math.min(920 * scale, w - pad * 2);
      const cardH = 220 * scale;
      const cy = h - cardH - pad;

      roundRectPath(ctx, pad, cy, cardW, cardH, 24 * scale);
      ctx.fillStyle = "rgba(24, 24, 26, 0.80)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2 * scale;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${34 * scale}px sans-serif`;
      ctx.fillText(`${cityState}`, pad + 28 * scale, cy + 62 * scale);
      ctx.font = `400 ${25 * scale}px sans-serif`;
      ctx.fillText(addrText, pad + 28 * scale, cy + 114 * scale);
      ctx.fillText(`Lat/Lon: ${coordText}`, pad + 28 * scale, cy + 158 * scale);
      ctx.fillText(`${clock.date} • ${clock.time12}${state.temp !== null ? ` • ${state.temp}°C` : ""}`, pad + 28 * scale, cy + 198 * scale);
    }
    ctx.restore();
  }

  async function saveImageToDevice(dataUrl) {
    const fileName = `GpsCamShot_${Date.now()}.jpg`;
    const base64Data = dataUrl.split(",")[1];
    const cap = window.Capacitor;

    if (cap && cap.Plugins && cap.Plugins.Filesystem) {
      await cap.Plugins.Filesystem.writeFile({
        path: `Pictures/GpsCamShot/${fileName}`,
        data: base64Data,
        directory: "EXTERNAL_STORAGE",
        recursive: true
      });
      showToast("Saved: Pictures/GpsCamShot");
      return;
    }

    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = fileName;
    a.click();
    showToast("Photo Saved");
  }

  shutterBtn.addEventListener("click", async () => {
    const w = video.videoWidth || 1920;
    const h = video.videoHeight || 1080;
    renderCanvas.width = w;
    renderCanvas.height = h;

    const ctx = renderCanvas.getContext("2d");
    ctx.drawImage(video, 0, 0, w, h);
    burnStampOnCanvas(ctx, w, h);

    const dataUrl = renderCanvas.toDataURL("image/jpeg", 0.96);
    try {
      await saveImageToDevice(dataUrl);
    } catch (_) {
      showToast("Storage permission needed");
    }
  });

  switchCamBtn.addEventListener("click", () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    startCamera();
  });

  document.querySelectorAll(".style-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".style-chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentStyle = btn.dataset.style || "split";
      renderOverlay();
    });
  });

  editBtn.addEventListener("click", () => {
    document.getElementById("inputArea").value = state.area;
    document.getElementById("inputCity").value = state.city;
    document.getElementById("inputState").value = state.stateName;
    document.getElementById("inputPin").value = state.pincode;
    editModal.classList.remove("hidden");
  });

  cancelEditBtn.addEventListener("click", () => editModal.classList.add("hidden"));

  editForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.area = document.getElementById("inputArea").value.trim();
    state.city = document.getElementById("inputCity").value.trim().toUpperCase();
    state.stateName = document.getElementById("inputState").value.trim().toUpperCase();
    state.pincode = document.getElementById("inputPin").value.trim();
    editModal.classList.add("hidden");
    renderOverlay();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopCamera();
      clearInterval(overlayTimer);
    } else {
      startCamera();
      overlayTimer = setInterval(renderOverlay, 15000);
    }
  });

  renderOverlay();
  startCamera();
  startGps();
  overlayTimer = setInterval(renderOverlay, 15000);
})();
