import { translate } from "../locales.js";

const endpoint = "/api/play-auth?action=";
const pendingKey = "treats-google-return";

// Keep the return destination in this tab. The board, key and shared game URL
// must never become part of a Google request or the server's return address.
function loginReturn() {
  const url = new URL(location.href);
  const outcome = url.searchParams.get("login");
  if (outcome !== "success" && outcome !== "failed") return {};
  url.searchParams.delete("login");
  let previous;
  try {
    const saved = JSON.parse(sessionStorage.getItem(pendingKey));
    sessionStorage.removeItem(pendingKey);
    if (saved?.until > Date.now()) previous = saved;
  } catch {
    // The usual saved-game controls still work without session storage.
  }
  if (previous?.game) url.searchParams.set("g", previous.game);
  history.replaceState(history.state, "", url);
  return { ...previous, outcome };
}

export function playAccount() {
  const root = document.querySelector("#play-account");
  const origins = document.querySelector('meta[name="treats-google"]')?.content;
  if (origins === undefined) {
    root.remove();
    return null;
  }
  const enabled = origins.split(",").includes(location.origin);
  const previous = enabled ? loginReturn() : {};
  const setup = root.parentElement;
  const settings = root.nextElementSibling;
  const status = document.querySelector("#play-account-status");
  const login = document.querySelector("#play-login");
  const privacy = root.querySelector('a[href="/privacy.html"]');
  const logout = document.querySelector("#play-logout");
  let signedIn = false;
  let checking = true;
  let notice = "";
  let sequence = 0;
  let language;
  let paused;

  function render(nextLanguage, gameAccess) {
    language = nextLanguage;
    paused = gameAccess;
    if (!enabled) return;
    if (paused) {
      if (root.parentNode !== paused) paused.append(root);
    } else if (root.parentNode !== setup) setup.insertBefore(root, settings);
    root.hidden = false;
    privacy.href = language === "it" ? "/privacy.html#it" : "/privacy.html";
    const label = checking ? "playCheckingLogin" : notice ||
      (signedIn ? "playSignedIn" : paused ? "playResumeLogin" : "playGuest");
    status.textContent = translate(language, label);
    login.hidden = checking || signedIn;
    logout.hidden = !signedIn;
    root.classList.toggle("signed-in", signedIn);
  }

  function watch(onChange, context) {
    if (!enabled) return;
    function update(value, message = "") {
      checking = false;
      notice = message;
      if (value !== signedIn) {
        signedIn = value;
        onChange(value);
      }
      render(language, paused);
    }
    async function refresh(initial = false) {
      const current = ++sequence;
      try {
        const response = await fetch(endpoint + "session", {
          credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
          redirect: "error", signal: AbortSignal.timeout(4500),
        });
        if (!response.ok) throw Error();
        const { signedIn: authenticated } = await response.json();
        if (typeof authenticated !== "boolean") throw Error();
        if (current === sequence) update(authenticated,
          initial && previous.outcome && !authenticated ? "playLoginFailed" : "");
      } catch {
        if (current === sequence) update(false, "playLoginUnavailable");
      }
    }
    login.addEventListener("click", () => {
      try {
        sessionStorage.setItem(pendingKey, JSON.stringify({
          ...context(),
          until: Date.now() + 600_000,
        }));
      } catch {
        // Storage is optional for login.
      }
    });
    logout.addEventListener("click", async () => {
      ++sequence;
      logout.disabled = true;
      try {
        const response = await fetch(endpoint + "logout", {
          method: "POST", credentials: "same-origin", redirect: "error",
          referrerPolicy: "origin", signal: AbortSignal.timeout(5000),
        });
        if (response.status !== 204) throw Error();
        update(false);
        login.focus();
      } catch {
        update(true, "playLogoutFailed");
      } finally {
        logout.disabled = false;
      }
    });
    window.addEventListener("treats-session-ended", () => {
      ++sequence;
      update(false, "playLoginExpired");
    });
    window.addEventListener("pageshow", event => {
      if (event.persisted) void refresh();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !logout.disabled) void refresh();
    });
    void refresh(true);
  }

  return { enabled, previous, render, watch };
}
