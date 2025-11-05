from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import os
import shutil
import uuid
from typing import Dict, List, Optional
from pydantic import BaseModel
# LangChain imports
from langchain_community.document_loaders import PyMuPDFLoader
from langchain_community.vectorstores import FAISS
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_tavily import TavilySearch
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_huggingface import HuggingFaceEmbeddings

app = FastAPI(title="RAG Application Backend")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configuration
UPLOAD_DIR = "uploaded_files"
VECTOR_STORE_DIR = "vector_stores"

# Create directories if they don't exist
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(VECTOR_STORE_DIR, exist_ok=True)

# Initialize models and tools with Google Gemini
# Note: You need to set these environment variables in your system
# os.environ["GOOGLE_API_KEY"] = "your-google-api-key"
# os.environ["TAVILY_API_KEY"] = "your-tavily-api-key"
class ChatRequest(BaseModel):
    question: str
    repository_id: str
# Using Google Gemini models
llm = ChatGoogleGenerativeAI(model="models/gemini-2.5-flash", temperature=0)

embedding_model = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
tool = TavilySearch(max_results=3)
text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)

# Prompt templates
answer_determination_prompt = PromptTemplate.from_template("""
You are an AI assistant tasked with determining if the provided context from a PDF contains sufficient information to answer a user's question.

Context from PDF: {context}

User Question: {question}

First, carefully analyze if the context provides adequate information to the question.

If the context contains sufficient information to answer the question, respond with a complete and accurate answer based ONLY on the provided context.

If the context does NOT contain sufficient information to fully answer the question, respond with exactly: "[NEED_WEB_SEARCH]"

Your response:
""")

web_search_prompt = PromptTemplate.from_template("""
You are an AI assistant that answers questions using web search results.

Question: {question}

Web Search Results: {web_results}

Please provide a comprehensive answer to the question based on the web search results. 
At the end of your response, add a note that this information was obtained from web search.

Your response:
""")

# In-memory storage for vector stores (in production, use proper database)
vector_stores: Dict[str, FAISS] = {}

def process_pdf(file_path: str, repository_id: str) -> FAISS:
    """Process PDF file and create/update vector store"""
    try:
        # Load PDF
        loader = PyMuPDFLoader(file_path)
        docs = loader.load()
        
        # Split into chunks
        chunks = text_splitter.split_documents(docs)
        
        if not chunks:
            raise ValueError("No text content found in PDF")
        
        # Create or update vector store
        if repository_id in vector_stores:
            # Add to existing vector store
            vector_stores[repository_id].add_documents(chunks)
        else:
            # Create new vector store
            vector_stores[repository_id] = FAISS.from_documents(chunks, embedding_model)
        
        # Save vector store to disk
        vector_store_path = os.path.join(VECTOR_STORE_DIR, f"{repository_id}.faiss")
        vector_stores[repository_id].save_local(vector_store_path)
        
        return vector_stores[repository_id]
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing PDF: {str(e)}")

def load_vector_store(repository_id: str) -> Optional[FAISS]:
    """Load vector store from disk"""
    try:
        vector_store_path = os.path.join(VECTOR_STORE_DIR, f"{repository_id}.faiss")
        if os.path.exists(vector_store_path):
            vector_store = FAISS.load_local(vector_store_path, embedding_model, allow_dangerous_deserialization=True)
            vector_stores[repository_id] = vector_store
            return vector_store
        return None
    except Exception:
        return None

@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...), repository_id: str = Form(...)):
    """Endpoint to upload and process PDF files"""
    try:
        # Validate file type
        if not file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="Only PDF files are allowed")
        
        # Generate unique filename
        file_extension = os.path.splitext(file.filename)[1]
        unique_filename = f"{repository_id}_{uuid.uuid4()}{file_extension}"
        file_path = os.path.join(UPLOAD_DIR, unique_filename)
        
        # Save uploaded file
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # Process PDF and create/update vector store
        vector_store = process_pdf(file_path, repository_id)
        
        # Clean up uploaded file
        os.remove(file_path)
        
        return JSONResponse(
            content={
                "message": "PDF processed successfully",
                "repository_id": repository_id,
                "document_count": len(vector_store.docstore._dict)
            },
            status_code=200
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

@app.post("/chat")
async def chat_endpoint(request: ChatRequest):
    """Endpoint to handle chat questions"""
    try:
        question = request.question
        repository_id = request.repository_id
        # Load vector store for the repository
        vector_store = vector_stores.get(repository_id)
        if not vector_store:
            vector_store = load_vector_store(repository_id)
        
        if not vector_store:
            raise HTTPException(status_code=404, detail="No documents found for this repository")
        
        # Search for relevant chunks
        relevant_docs = vector_store.similarity_search(question, k=4)
        context = "\n\n".join([doc.page_content for doc in relevant_docs])
        
        # First pass: Try to answer from context
        determination_chain = answer_determination_prompt | llm | StrOutputParser()
        initial_response = determination_chain.invoke({
            "context": context,
            "question": question
        })
        
        # Check if web search is needed
        if "[NEED_WEB_SEARCH]" in initial_response:
            # Perform web search
            web_results = tool.invoke(question)
            
            # Generate answer from web search
            web_chain = web_search_prompt | llm | StrOutputParser()
            final_response = web_chain.invoke({
                "question": question,
                "web_results": web_results
            })
            
            return JSONResponse(
                content={
                    "answer": final_response,
                    "is_web_search": True
                },
                status_code=200
            )
        else:
            return JSONResponse(
                content={
                    "answer": initial_response,
                    "is_web_search": False
                },
                status_code=200
            )
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat processing failed: {str(e)}")

@app.get("/")
async def root():
    return {"message": "RAG Application Backend is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)