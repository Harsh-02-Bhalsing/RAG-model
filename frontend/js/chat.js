let repositories = JSON.parse(localStorage.getItem('repositories')) || [];
let selectedRepositoryId = null;

function navigateToHome() {
    window.location.href = 'index.html';
}

// Load repositories on page load
document.addEventListener('DOMContentLoaded', function() {
    loadRepositorySelect();
});

function loadRepositorySelect() {
    const select = document.getElementById('repositorySelect');
    
    select.innerHTML = '<option value="">Select a repository</option>' +
        repositories.map(repo => 
            `<option value="${repo.id}">${repo.name}</option>`
        ).join('');
}

function onRepositorySelect() {
    const select = document.getElementById('repositorySelect');
    selectedRepositoryId = select.value;
    
    const repoDisplay = document.getElementById('selectedRepoDisplay');
    const chatInput = document.getElementById('chatInput');
    const sendButton = document.getElementById('sendButton');
    
    if (selectedRepositoryId) {
        const repo = repositories.find(r => r.id === selectedRepositoryId);
        repoDisplay.textContent = `Selected: ${repo.name}`;
        repoDisplay.style.color = '#667eea';
        chatInput.disabled = false;
        sendButton.disabled = false;
        
        // Clear chat messages and show welcome
        document.getElementById('chatMessages').innerHTML = `
            <div class="welcome-message">
                <p>Repository "${repo.name}" selected. You can now ask questions about your documents.</p>
            </div>
        `;
    } else {
        repoDisplay.textContent = 'No repository selected';
        repoDisplay.style.color = '#666';
        chatInput.disabled = true;
        sendButton.disabled = true;
        
        document.getElementById('chatMessages').innerHTML = `
            <div class="welcome-message">
                <p>Welcome! Please select a repository to start chatting with your documents.</p>
            </div>
        `;
    }
}

async function sendMessage() {
    const chatInput = document.getElementById('chatInput');
    const message = chatInput.value.trim();
    
    if (!message || !selectedRepositoryId) return;
    
    // Add user message to chat
    addMessageToChat(message, 'user');
    chatInput.value = '';
    
    try {
        const response = await fetch('http://localhost:8000/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                question: message,
                repository_id: selectedRepositoryId
            })
        });
        
        if (response.ok) {
            const data = await response.json();
            addMessageToChat(data.answer, 'bot', data.is_web_search);
        } else {
            throw new Error('Chat failed');
        }
    } catch (error) {
        addMessageToChat('Sorry, I encountered an error while processing your question. Please try again.', 'bot');
        console.error('Chat error:', error);
    }
}

function addMessageToChat(message, sender, isWebSearch = false) {
    const chatMessages = document.getElementById('chatMessages');
    
    // Remove welcome message if it exists
    const welcomeMessage = chatMessages.querySelector('.welcome-message');
    if (welcomeMessage) {
        welcomeMessage.remove();
    }
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}-message ${isWebSearch ? 'web-response' : ''}`;
    
    if (isWebSearch) {
        messageDiv.innerHTML = `
            <strong>🌐 Web Search Response:</strong><br>
            ${message}
            <div style="margin-top: 8px; font-size: 0.8em; color: #666;">
                <em>This answer was obtained from web search and may not be fully reliable.</em>
            </div>
        `;
    } else {
        messageDiv.textContent = message;
    }
    
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Allow sending message with Enter key
document.getElementById('chatInput').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        sendMessage();
    }
});