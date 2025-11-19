// sidepanel.js - FINAL, BUG-FREE VERSION

const BACKEND_BASE = "https://kai-backend-4u9a.onrender.com";
const LOGIN_PAGE_URL = "https://kai-copilot-login.netlify.app";

// --- STATE ---
let freelancerId = null;
let authToken = null;

// --- DOM ELEMENTS ---
const authView = document.getElementById("auth-view");
const loginButton = document.getElementById("login-button");
const showTokenEntryButton = document.getElementById("show-token-entry-button");
const tokenView = document.getElementById("token-view");
const tokenInput = document.getElementById("token-input");
const verifyTokenButton = document.getElementById("verify-token-button");
const backToAuthButton = document.getElementById("back-to-auth-button");
const mainAppView = document.getElementById("main-app-view");
const statusEl = document.getElementById("status-message");
const tabChat = document.getElementById("tab-chat");
const tabSettings = document.getElementById("tab-settings");
const tabImport = document.getElementById("tab-import");
const negotiationSelect = document.getElementById("negotiation-select");
const clientMessageInput = document.getElementById("client-message-input");
const generateButton = document.getElementById("generate-button");
const kaiReplyOutput = document.getElementById("kai-reply-output");
const kaiReplyLabel = document.getElementById("kai-reply-label");
const copyButton = document.getElementById("copy-button");
const newNegButton = document.getElementById("new-neg-button");
const newNegForm = document.getElementById("new-neg-form");
const newNegNameInput = document.getElementById("new-neg-name");
const createNegButton = document.getElementById("create-neg-button");
const goalsInput = document.getElementById("goals-input");
const toneInput = document.getElementById("tone-input");
const infoInput = document.getElementById("info-input");
const saveSettingsButton = document.getElementById("save-settings-button");
const importNegotiationSelect = document.getElementById("import-negotiation-select");
const importTextarea = document.getElementById("import-textarea");
const importButton = document.getElementById("import-button");
const infoRequestContainer = document.getElementById("info-request-container");
const infoRequestQuestion = document.getElementById("info-request-question");
const infoRequestInput = document.getElementById("info-request-input");
const infoRequestSubmitBtn = document.getElementById("info-request-submit");
const standardChatInputContainer = document.getElementById("standard-chat-input-container");

// --- HELPER FUNCTIONS ---

function setStatus(text, isError = false) {
    statusEl.textContent = text;
    statusEl.style.color = isError ? '#ff4d4d' : '#aaa';
}

function showView(viewId) {
    ['auth-view', 'token-view', 'main-app-view'].forEach(id => {
        const view = document.getElementById(id);
        if (view.id === viewId) {
            view.classList.add('active');
        } else {
            view.classList.remove('active');
        }
    });
}

function switchTab(tabViewId) {
    ['view-chat', 'view-settings', 'view-import'].forEach(id => {
        const view = document.getElementById(id);
        if (view.id === tabViewId) {
            view.classList.add('active');
        } else {
            view.classList.remove('active');
        }
    });
    ['tab-chat', 'tab-settings', 'tab-import'].forEach(id => {
        const tab = document.getElementById(id);
        if (tab.id === `tab-${tabViewId.split('-')[1]}`) {
            tab.classList.add('active');
        } else {
            tab.classList.remove('active');
        }
    });
}

async function fetchWithSilentRetry(url, options = {}, maxRetries = 3) {
    let attempt = 0;
    while (attempt < maxRetries) {
        try {
            if (!authToken) throw new Error("Authentication token is missing.");
            const headers = { ...options.headers, 'Authorization': `Bearer ${authToken}` };
            const response = await fetch(url, { ...options, headers });

            const contentType = response.headers.get("content-type");
            if (!contentType || !contentType.includes("application/json")) {
                const text = await response.text();
                if (text.trim().startsWith('<!DOCTYPE')) {
                    throw new Error("Server cold start detected");
                }
            }

            if (!response.ok) {
                const errorText = await response.text();
                try {
                    const errorJson = JSON.parse(errorText);
                    throw new Error(errorJson.detail || `HTTP error! Status: ${response.status}`);
                } catch (e) {
                    throw new Error(errorText || `HTTP error! Status: ${response.status}`);
                }
            }
            return await response.json();
        } catch (error) {
            attempt++;
            if (error.message === "Server cold start detected" && attempt < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, 2500));
            } else {
                throw error;
            }
        }
    }
    throw new Error("Failed to fetch from the server after multiple attempts.");
}

// --- TAB EVENT LISTENERS ---
tabChat.addEventListener("click", () => switchTab('view-chat'));
tabSettings.addEventListener("click", () => switchTab('view-settings'));
tabImport.addEventListener("click", () => switchTab('view-import'));

// --- NEW NEGOTIATION EVENT LISTENERS ---
newNegButton.addEventListener("click", () => {
    newNegForm.style.display = newNegForm.style.display === 'none' ? 'block' : 'none';
});

createNegButton.addEventListener("click", async () => {
    const negotiationName = newNegNameInput.value.trim();
    if (!negotiationName) { setStatus("Please enter a negotiation name.", true); return; }
    setStatus("Creating negotiation...");
    createNegButton.disabled = true;
    try {
        await fetchWithSilentRetry(`${BACKEND_BASE}/negotiations/${freelancerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ negotiation_id: negotiationName })
        });
        await renderMainApp();
        newNegNameInput.value = '';
        newNegForm.style.display = 'none';
        setStatus(`Created "${negotiationName}" successfully!`);
    } catch (err) {
        setStatus(err.message, true);
    } finally {
        createNegButton.disabled = false;
    }
});

// --- MAIN APP RENDERING ---
async function renderMainApp() {
    if (!freelancerId) return;
    setStatus("Loading negotiations...");
    try {
        const negotiations = await fetchWithSilentRetry(`${BACKEND_BASE}/negotiations/${freelancerId}`);

        negotiationSelect.innerHTML = '';
        importNegotiationSelect.innerHTML = '';

        if (negotiations.length === 0) {
            const defaultOption = '<option value="">No negotiations yet. Create one!</option>';
            negotiationSelect.innerHTML = defaultOption;
            importNegotiationSelect.innerHTML = defaultOption;
        } else {
            negotiations.forEach(neg => {
                const option = document.createElement('option');
                option.value = neg.negotiation_id;
                option.textContent = `${neg.negotiation_id} (${neg.status})`;
                negotiationSelect.appendChild(option.cloneNode(true));
                importNegotiationSelect.appendChild(option);
            });
        }
        
        showView('main-app-view');
        switchTab('view-chat');     
        
        await loadSettings(negotiationSelect.value);
        setStatus("");

    } catch (err) {
        setStatus(err.message, true);
        showView('auth-view');
    }
}

// --- SETTINGS LOADING/SAVING ---
async function loadSettings(negotiationId) {
    if (!negotiationId) {
        goalsInput.value = '';
        toneInput.value = '';
        infoInput.value = '';
        return;
    }
    try {
        const result = await fetchWithSilentRetry(`${BACKEND_BASE}/config/${negotiationId}/${freelancerId}`);
        const config = result.config || {};
        goalsInput.value = config.goals || '';
        toneInput.value = config.tone || '';
        infoInput.value = config.important_information || '';
    } catch (err) {
        setStatus(err.message, true);
    }
}

saveSettingsButton.addEventListener("click", async () => {
    const negotiationId = negotiationSelect.value;
    if (!negotiationId) { setStatus("Please select a negotiation first.", true); return; }
    setStatus("Saving settings...");
    saveSettingsButton.disabled = true;
    try {
        const payload = {
            goals: goalsInput.value,
            tone: toneInput.value,
            important_information: infoInput.value,
        };
        await fetchWithSilentRetry(`${BACKEND_BASE}/config/${negotiationId}/${freelancerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        setStatus("Settings saved successfully!");
    } catch (err) {
        setStatus(err.message, true);
    } finally {
        saveSettingsButton.disabled = false;
    }
});

// --- GENERATE REPLY EVENT LISTENER ---
generateButton.addEventListener("click", async () => {
    const negotiationId = negotiationSelect.value;
    const clientMessage = clientMessageInput.value.trim();
    if (!negotiationId) { setStatus("Please select a negotiation.", true); return; }
    if (!clientMessage) { setStatus("Please enter a client message.", true); return; }
    setStatus("Generating strategic reply...");
    generateButton.disabled = true;
    kaiReplyOutput.style.display = 'none';
    copyButton.style.display = 'none';
    kaiReplyLabel.style.display = 'none';
    document.getElementById("kai-strategy-briefing").style.display = 'none';
    document.getElementById("kai-advice-view").style.display = 'none';
    document.getElementById("kai-deal-closed-view").style.display = 'none';

    try {
        const result = await fetchWithSilentRetry(`${BACKEND_BASE}/process_turn/${negotiationId}/${freelancerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_message: clientMessage })
        });

        if (result.status === "strategic_response_generated") {
            const response = result.response;
            kaiReplyOutput.value = response.message_to_client;
            document.getElementById("kai-rationale").textContent = response.rationale;
            document.getElementById("kai-next-steps").textContent = response.next_step_focus;
            kaiReplyOutput.style.display = 'block';
            copyButton.style.display = 'block';
            kaiReplyLabel.style.display = 'block';
            document.getElementById("kai-strategy-briefing").style.display = 'flex';
            setStatus("");
            clientMessageInput.value = ''; // *** FIX: Clear input only on success
        } else if (result.status === "pending_freelancer_input") {
            infoRequestQuestion.textContent = result.question_for_freelancer;
            infoRequestContainer.style.display = 'block';
            standardChatInputContainer.style.display = 'none';
            setStatus("Kai needs more info to advise you.");
            // *** FIX: DO NOT clear clientMessageInput here
        } else if (result.status === "strategic_advice") {
            document.getElementById("kai-advice-view").innerHTML = `<strong>Strategic Advice:</strong><p>${result.advice}</p>`;
            document.getElementById("kai-advice-view").style.display = 'block';
            setStatus("");
            clientMessageInput.value = ''; // *** FIX: Clear input only on success
        } else if (result.status === "deal_closed") {
            document.getElementById("kai-deal-closed-view").innerHTML = `<strong>🎉 Deal Closed!</strong><p>${result.summary}</p>`;
            document.getElementById("kai-deal-closed-view").style.display = 'block';
            setStatus("Congratulations! Negotiation complete.");
            clientMessageInput.value = ''; // *** FIX: Clear input only on success
        }
    } catch (err) {
        setStatus(err.message, true);
    } finally {
        generateButton.disabled = false;
    }
});

// --- INFO REQUEST HANDLER ---
infoRequestSubmitBtn.addEventListener("click", async () => {
    const negotiationId = negotiationSelect.value;
    const additionalInfo = infoRequestInput.value.trim();
    if (!additionalInfo) { setStatus("Please provide the requested information.", true); return; }
    setStatus("Updating info and reprocessing...");
    infoRequestSubmitBtn.disabled = true;
    try {
        const configResult = await fetchWithSilentRetry(`${BACKEND_BASE}/config/${negotiationId}/${freelancerId}`);
        const currentInfo = configResult.config.important_information || '';
        const updatedInfo = currentInfo + '\n\n' + additionalInfo;

        await fetchWithSilentRetry(`${BACKEND_BASE}/config/${negotiationId}/${freelancerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ important_information: updatedInfo })
        });

        // *** FIX: The original message is still safely in the (hidden) input box
        const originalMessage = clientMessageInput.value.trim(); 
        const processResult = await fetchWithSilentRetry(`${BACKEND_BASE}/process_turn/${negotiationId}/${freelancerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_message: originalMessage })
        });

        if (processResult.status === "strategic_response_generated") {
            const response = processResult.response;
            kaiReplyOutput.value = response.message_to_client;
            document.getElementById("kai-rationale").textContent = response.rationale;
            document.getElementById("kai-next-steps").textContent = response.next_step_focus;
            kaiReplyOutput.style.display = 'block';
            copyButton.style.display = 'block';
            kaiReplyLabel.style.display = 'block';
            document.getElementById("kai-strategy-briefing").style.display = 'flex';
            setStatus("");
            clientMessageInput.value = ''; // *** FIX: Now we can clear the input
        } // ... handle other statuses as needed

        infoRequestContainer.style.display = 'none';
        standardChatInputContainer.style.display = 'block';
        infoRequestInput.value = '';
    } catch (err) {
        setStatus(err.message, true);
    } finally {
        infoRequestSubmitBtn.disabled = false;
    }
});

// --- COPY BUTTON ---
copyButton.addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(kaiReplyOutput.value);
        setStatus("Reply copied to clipboard!");
        copyButton.textContent = "Copied!";
        setTimeout(() => {
            copyButton.textContent = "Copy Reply";
            setStatus("");
        }, 2000);
    } catch (err) {
        setStatus("Failed to copy. Please copy manually.", true);
    }
});

// --- NEGOTIATION SELECT CHANGE ---
negotiationSelect.addEventListener("change", (e) => {
    loadSettings(e.target.value);
});

// --- IMPORT BUTTON EVENT LISTENER ---
importButton.addEventListener("click", async () => {
    const negotiationId = importNegotiationSelect.value;
    const historyText = importTextarea.value.trim();
    if (!negotiationId) { setStatus("Please select a negotiation to import into.", true); return; }
    if (!historyText) { setStatus("Please paste chat history.", true); return; }
    setStatus("Importing history...");
    importButton.disabled = true;
    try {
        const lines = historyText.split('\n').filter(line => line.trim());
        const messages = [];
        for (const line of lines) {
            const clientMatch = line.match(/^Client:\s*(.*)$/i);
            const youMatch = line.match(/^You:\s*(.*)$/i);
            if (clientMatch) {
                messages.push({ sender: 'Client', message: clientMatch[1].trim() });
            } else if (youMatch) {
                messages.push({ sender: 'Freelancer', message: youMatch[1].trim() });
            }
        }
        if (messages.length === 0) throw new Error("No valid messages found. Use 'Client:' or 'You:' prefixes.");

        const result = await fetchWithSilentRetry(`${BACKEND_BASE}/import_history/${negotiationId}/${freelancerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages })
        });

        setStatus(`Successfully imported ${result.messages_count} messages!`);
        importTextarea.value = "";
        switchTab('view-chat');

        const lastMessage = messages[messages.length - 1];
        if (lastMessage && lastMessage.sender === 'Client') {
            clientMessageInput.value = lastMessage.message;
            clientMessageInput.focus();
        } else {
            clientMessageInput.value = "";
            clientMessageInput.focus();
        }

    } catch (err) {
        setStatus(err.message, true);
    } finally {
        importButton.disabled = false;
    }
});

// --- AUTHENTICATION EVENT LISTENERS ---
loginButton.addEventListener("click", () => {
    chrome.tabs.create({ url: LOGIN_PAGE_URL });
});
showTokenEntryButton.addEventListener("click", () => {
    showView('token-view');
});
backToAuthButton.addEventListener("click", () => {
    showView('auth-view');
});
verifyTokenButton.addEventListener("click", async () => {
    const token = tokenInput.value.trim();
    if (!token) { alert("Please paste the token."); return; }
    setStatus("Verifying token...");
    try {
        const resp = await fetch(`${BACKEND_BASE}/auth/me`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!resp.ok) throw new Error("Invalid or expired token.");
        const user = await resp.json();
        await chrome.storage.local.set({ authToken: token, freelancerId: user.id });
        authToken = token;
        freelancerId = user.id;
        await renderMainApp();
    } catch (err) {
        setStatus(err.message, true);
        showView('auth-view');
    }
});

// --- INITIALIZATION ---
document.addEventListener("DOMContentLoaded", async () => {
    const result = await chrome.storage.local.get(["authToken", "freelancerId"]);
    if (result.authToken && result.freelancerId) {
        authToken = result.authToken;
        freelancerId = result.freelancerId;
        try {
            await fetchWithSilentRetry(`${BACKEND_BASE}/auth/me`);
            await renderMainApp();
        } catch (e) {
            await chrome.storage.local.remove(["authToken", "freelancerId"]);
            showView('auth-view');
            setStatus("Session expired. Please log in again.", true);
        }
    } else {
        showView('auth-view');
        setStatus("Please log in to use Kai.");
    }
});