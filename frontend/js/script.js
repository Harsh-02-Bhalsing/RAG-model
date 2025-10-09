// Global state to store repositories
let repositories = JSON.parse(localStorage.getItem('repositories')) || [];

// Navigation functions
function navigateToUpload() {
    window.location.href = 'upload.html';
}

function navigateToChat() {
    window.location.href = 'chat.html';
}

// Modal functions
function openCreateRepositoryModal() {
    document.getElementById('createRepoModal').style.display = 'block';
}

function closeCreateRepositoryModal() {
    document.getElementById('createRepoModal').style.display = 'none';
    document.getElementById('createRepoForm').reset();
}

// Create repository form handler
document.getElementById('createRepoForm').addEventListener('submit', function(e) {
    e.preventDefault();
    
    const repoName = document.getElementById('repoName').value.trim();
    
    if (repoName) {
        const newRepo = {
            id: Date.now().toString(),
            name: repoName,
            documents: []
        };
        
        repositories.push(newRepo);
        localStorage.setItem('repositories', JSON.stringify(repositories));
        
        closeCreateRepositoryModal();
        alert(`Repository "${repoName}" created successfully!`);
    }
});

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('createRepoModal');
    if (event.target === modal) {
        closeCreateRepositoryModal();
    }
}