const API_URL = "https://script.google.com/macros/s/AKfycbzZxfZqFacPfP8_kQHByjX6IZZpv8S5DTE61W3OtC73ZVq-2ZRVADNbNzNcLouwp_-rzw/exec";
const OPERATOR_CACHE_HOURS = 1;

let currentOperator = "";
let currentStudentId = "";
let progressTimer = null;
let currentIp = "";

document.addEventListener("DOMContentLoaded", async () => {
  const loginPage = document.getElementById("loginPage");
  const mainPage = document.getElementById("mainPage");
  const operatorNameInput = document.getElementById("operatorName");
  const showOperator = document.getElementById("showOperator");
  const studentIdInput = document.getElementById("studentId");
  const studentNameInput = document.getElementById("studentName");
  const resultArea = document.getElementById("resultArea");
  const resultBadge = document.getElementById("resultBadge");
  const resultText = document.getElementById("resultText");
  const detailBox = document.getElementById("detailBox");
  const registerBox = document.getElementById("registerBox");
  const progressWrap = document.getElementById("progressWrap");
  const progressBar = document.getElementById("progressBar");
  const enterBtn = document.getElementById("enterBtn");
  const backBtn = document.getElementById("backBtn");
  const searchBtn = document.getElementById("searchBtn");
  const registerBtn = document.getElementById("registerBtn");
  const cancelBtn = document.getElementById("cancelBtn");

  function normalizeInputId(value) {
    return String(value || "").trim().toUpperCase();
  }

  async function getPublicIp() {
    try {
      const res = await fetch("https://api.ipify.org?format=json");
      const data = await res.json();
      return data.ip || "未知IP";
    } catch (error) {
      return "未知IP";
    }
  }

  function getOperatorCache() {
    try {
      return JSON.parse(localStorage.getItem("pickup_operator_cache") || "{}");
    } catch (error) {
      return {};
    }
  }

  function setOperatorCache(operatorName, ip) {
    const data = {
      operatorName,
      ip,
      time: Date.now()
    };
    localStorage.setItem("pickup_operator_cache", JSON.stringify(data));
  }

  function clearOperatorCache() {
    localStorage.removeItem("pickup_operator_cache");
  }

  function isOperatorCacheValid(cache, ip) {
    if (!cache || !cache.operatorName || !cache.ip || !cache.time) return false;
    if (cache.ip !== ip) return false;

    const limit = OPERATOR_CACHE_HOURS * 60 * 60 * 1000;
    return Date.now() - cache.time <= limit;
  }

  function startProgress() {
    stopProgressImmediately();
    progressWrap.classList.remove("hidden");
    progressBar.style.width = "8%";

    let progress = 8;
    progressTimer = setInterval(() => {
      if (progress < 92) {
        progress += 6;
        progressBar.style.width = progress + "%";
      }
    }, 120);
  }

  function stopProgress() {
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }

    progressBar.style.width = "100%";

    setTimeout(() => {
      progressWrap.classList.add("hidden");
      progressBar.style.width = "0%";
    }, 250);
  }

  function stopProgressImmediately() {
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
    progressWrap.classList.add("hidden");
    progressBar.style.width = "0%";
  }

  function resetResult() {
    resultArea.classList.add("hidden");
    registerBox.classList.add("hidden");
    resultBadge.textContent = "";
    resultText.textContent = "";
    detailBox.textContent = "";
    studentNameInput.value = "";
  }

  function jsonpRequest(params) {
    return new Promise((resolve, reject) => {
      if (!API_URL || API_URL.includes("把你的 Apps Script 網址貼這裡")) {
        reject(new Error("請先在 script.js 設定 API_URL"));
        return;
      }

      const callbackName = "jsonp_callback_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
      const script = document.createElement("script");

      params.callback = callbackName;

      const queryString = new URLSearchParams(params).toString();
      script.src = API_URL + "?" + queryString;

      let finished = false;

      window[callbackName] = function(data) {
        finished = true;
        resolve(data);
        cleanup();
      };

      script.onerror = function() {
        if (!finished) {
          reject(new Error("無法連線到 Apps Script，請檢查部署網址與權限"));
          cleanup();
        }
      };

      const timeout = setTimeout(() => {
        if (!finished) {
          reject(new Error("連線逾時，請檢查 Apps Script 是否已正確部署"));
          cleanup();
        }
      }, 15000);

      function cleanup() {
        clearTimeout(timeout);
        if (script.parentNode) script.parentNode.removeChild(script);
        try {
          delete window[callbackName];
        } catch (e) {
          window[callbackName] = undefined;
        }
      }

      document.body.appendChild(script);
    });
  }

  function goToMainPage(operatorName) {
    currentOperator = operatorName;
    showOperator.textContent = operatorName;
    loginPage.classList.add("hidden");
    mainPage.classList.remove("hidden");
    operatorNameInput.value = operatorName;
    studentIdInput.focus();
  }

  function goToLoginPage() {
    currentOperator = "";
    currentStudentId = "";
    operatorNameInput.value = "";
    studentIdInput.value = "";
    studentNameInput.value = "";
    resetResult();
    stopProgressImmediately();
    mainPage.classList.add("hidden");
    loginPage.classList.remove("hidden");
    operatorNameInput.focus();
  }

  function saveOperator() {
    const name = operatorNameInput.value.trim();

    if (!name) {
      alert("請輸入操作人員名字");
      operatorNameInput.focus();
      return;
    }

    setOperatorCache(name, currentIp);
    goToMainPage(name);
  }

  function changeOperator() {
    clearOperatorCache();
    goToLoginPage();
  }

  function renderResult(res) {
    resultArea.classList.remove("hidden");

    if (res.status === "已領取") {
      resultBadge.textContent = "查詢結果";
      resultBadge.className = "status-chip badge-done";
      resultText.textContent = "已領取";
      detailBox.textContent =
        "學號：" + (res.studentId || "") + "\n" +
        "姓名：" + (res.name || "") + "\n" +
        "領取時間：" + (res.pickupTime || "") + "\n" +
        "操作人員：" + (res.operatorName || "") + "\n" +
        "IP：" + (res.ip || "");
      registerBox.classList.add("hidden");
      return;
    }

    resultBadge.textContent = "查詢結果";
    resultBadge.className = "status-chip badge-undone";
    resultText.textContent = "未領取";
    detailBox.textContent =
      "學號：" + (res.studentId || "") + "\n" +
      "狀態：未領取";

    registerBox.classList.remove("hidden");
  }

  async function searchStudent() {
    const rawId = studentIdInput.value.trim();

    if (!currentOperator) {
      alert("請先輸入操作人員");
      return;
    }

    if (!rawId) {
      alert("請輸入學號");
      studentIdInput.focus();
      return;
    }

    const hasLowercaseEnglish = /[a-z]/.test(rawId);
    const normalizedId = normalizeInputId(rawId);

    studentIdInput.value = normalizedId;
    currentStudentId = normalizedId;

    if (hasLowercaseEnglish) {
      alert("偵測到學號含小寫英文，已自動轉為大寫");
    }

    resetResult();
    startProgress();

    try {
      const res = await jsonpRequest({
        action: "checkStudent",
        studentId: normalizedId,
        operatorName: currentOperator,
        ip: currentIp
      });

      stopProgress();

      if (!res.ok) {
        alert(res.message || "查詢失敗");
        return;
      }

      renderResult(res);
    } catch (error) {
      stopProgress();
      alert("系統錯誤：" + error.message);
    }
  }

  async function confirmRegister() {
    const studentName = studentNameInput.value.trim();

    if (!currentStudentId) {
      alert("請先搜尋學號");
      return;
    }

    if (!studentName) {
      alert("請輸入學生名字");
      studentNameInput.focus();
      return;
    }

    startProgress();

    try {
      const res = await jsonpRequest({
        action: "registerPickup",
        studentId: currentStudentId,
        studentName: studentName,
        operatorName: currentOperator,
        ip: currentIp
      });

      stopProgress();

      if (!res.ok) {
        alert(res.message || "登記失敗");
        return;
      }

      alert("登記成功");

      renderResult({
        status: "已領取",
        studentId: res.studentId,
        name: res.studentName,
        pickupTime: res.pickupTime,
        operatorName: res.operatorName,
        ip: res.ip
      });
    } catch (error) {
      stopProgress();
      alert("系統錯誤：" + error.message);
    }
  }

  async function cancelRegisterAction() {
    if (!currentStudentId) {
      resetResult();
      return;
    }

    try {
      const res = await jsonpRequest({
        action: "cancelRegister",
        studentId: currentStudentId
      });

      alert(res.message || "已取消");
      resetResult();
      studentIdInput.value = "";
      studentNameInput.value = "";
      currentStudentId = "";
      studentIdInput.focus();
    } catch (error) {
      alert("系統錯誤：" + error.message);
    }
  }

  if (enterBtn) enterBtn.addEventListener("click", saveOperator);
  if (backBtn) backBtn.addEventListener("click", changeOperator);
  if (searchBtn) searchBtn.addEventListener("click", searchStudent);
  if (registerBtn) registerBtn.addEventListener("click", confirmRegister);
  if (cancelBtn) cancelBtn.addEventListener("click", cancelRegisterAction);

  if (studentIdInput) {
    studentIdInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        searchStudent();
      }
    });
  }

  stopProgressImmediately();
  resetResult();

  currentIp = await getPublicIp();

  const cache = getOperatorCache();
  if (isOperatorCacheValid(cache, currentIp)) {
    goToMainPage(cache.operatorName);
  } else {
    clearOperatorCache();
    goToLoginPage();
  }
});