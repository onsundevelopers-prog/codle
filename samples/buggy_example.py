# Sample file — open in VS Code with Codle extension to see issues

api_key = "sk-live-abc123supersecretkey"

def get_user(user_id):
    query = f"SELECT * FROM users WHERE id = {user_id}"
    return db.execute(query)

async def fetch_data():
    time.sleep(2)  # blocking in async
    return data

# TODO: fix this before launch

for item in items:
    for other in others:
        print(item, other)

console.log("debugging");
