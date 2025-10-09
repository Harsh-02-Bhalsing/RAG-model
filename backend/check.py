import os

# Check if API keys are set
def check_api_keys():
    google_key = os.getenv("GOOGLE_API_KEY")
    tavily_key = os.getenv("TAVILY_API_KEY")
    
    print("=== API Key Check ===")
    print(f"GOOGLE_API_KEY set: {'YES' if google_key else 'NO'}")
    print(f"TAVILY_API_KEY set: {'YES' if tavily_key else 'NO'}")
    
    if google_key:
        print(f"Google Key starts with: {google_key[:10]}...")
    if tavily_key:
        print(f"Tavily Key starts with: {tavily_key[:10]}...")
    print("=====================")

# Call this function before starting the server
check_api_keys()