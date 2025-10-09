let repositories = JSON.parse(localStorage.getItem('repositories')) || [];
let selectedRepositoryId = null;

function navigateToHome() {
    window.location.href = 'index.html';
}

// Load repositories on page load
document.addEventListener('DOMContentLoaded', function() {
    loadRepositories();
});

function loadRepositories() {
    const repositoriesGrid = document.getElementById('repositoriesGrid');
    
    if (repositories.length === 0) {
        repositoriesGrid.innerHTML = '<p style="text-align: center; color: white; font-size: 1.2rem;">No repositories found. Please create a repository first.</p>';
        return;
    }
    
    repositoriesGrid.innerHTML = repositories.map(repo => `
        <div class="repository-card" onclick="openUploadModal('${repo.id}')">
            <h3>${repo.name}</h3>
            <p>Documents: ${repo.documents.length}</p>
        </div>
    `).join('');
}

function openUploadModal(repoId) {
    selectedRepositoryId = repoId;
    const repo = repositories.find(r => r.id === repoId);
    document.getElementById('uploadModalTitle').textContent = `Upload PDF to ${repo.name}`;
    document.getElementById('uploadModal').style.display = 'block';
}

function closeUploadModal() {
    document.getElementById('uploadModal').style.display = 'none';
    document.getElementById('uploadForm').reset();
    document.getElementById('uploadStatus').innerHTML = '';
    selectedRepositoryId = null;
}

// Upload form handler
document.getElementById('uploadForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const fileInput = document.getElementById('pdfFile');
    const file = fileInput.files[0];
    
    if (!file) {
        showUploadStatus('Please select a PDF file', 'error');
        return;
    }
    
    if (file.type !== 'application/pdf') {
        showUploadStatus('Please select a valid PDF file', 'error');
        return;
    }
    
    try {
        showUploadStatus('Uploading and processing PDF...', '');
        
        const formData = new FormData();
        formData.append('file', file);
        formData.append('repository_id', selectedRepositoryId);
        
        const response = await fetch('http://localhost:8000/upload-pdf', {
            method: 'POST',
            body: formData
        });
        
        if (response.ok) {
            const result = await response.json();
            
            // Update local storage
            const repoIndex = repositories.findIndex(r => r.id === selectedRepositoryId);
            if (repoIndex !== -1) {
                repositories[repoIndex].documents.push({
                    name: file.name,
                    uploadDate: new Date().toISOString()
                });
                localStorage.setItem('repositories', JSON.stringify(repositories));
            }
            
            showUploadStatus('PDF uploaded and processed successfully!', 'success');
            setTimeout(() => {
                closeUploadModal();
                loadRepositories();
            }, 2000);
        } else {
            throw new Error('Upload failed');
        }
    } catch (error) {
        showUploadStatus('Error uploading file. Please try again.', 'error');
        console.error('Upload error:', error);
    }
});

function showUploadStatus(message, type) {
    const statusDiv = document.getElementById('uploadStatus');
    statusDiv.textContent = message;
    statusDiv.className = type;
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('uploadModal');
    if (event.target === modal) {
        closeUploadModal();
    }
}