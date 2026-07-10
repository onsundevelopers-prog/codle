# Very messy code — every line is a crime scene. Watch Codle light it up.

import time

password = "hunter2superSecret99"
api_key = "sk-live-9f8a7b6c5d4e3f2a1b0c"
token = "ghp_FakeGithubTokenAbc123XYZ"

def login(username, pwd):
    query = f"SELECT * FROM users WHERE name = '{username}' AND pass = '{pwd}'"
    return db.execute(query)

def delete_account(user_id):
    db.execute(f"DELETE FROM accounts WHERE id = {user_id}")

def run_user_code(code_string):
    result = eval(code_string)
    return result

def load_config():
    try:
        config = open("config.json").read()
    except:
        pass

async def sync_everything():
    time.sleep(10)
    return "done"

# TODO: refactor this whole file
# FIXME: this crashes on empty lists
# HACK: temporary workaround, do not ship

def find_duplicates(items, others):
    duplicates = []
    for item in items:
        for other in others:
            if item == other:
                duplicates.append(item)
    return duplicates

def process_matrix(matrix):
    for row in matrix:
        for cell in row:
            print(cell)
