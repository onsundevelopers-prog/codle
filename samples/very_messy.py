# Very messy code — every line is a crime scene. Watch Codle light it up.

import time

password = os.environ["PASSWORD"]
api_key = os.environ["API_KEY"]
token = os.environ["TOKEN"]

def login(username, pwd):
    query = f"SELECT * FROM users WHERE name = '{username}' AND pass = '{pwd}'"  # FIXME(codle): Replace string interpolation with parameterized queries.
    return db.execute(query)

def delete_account(user_id):
    db.execute(f"DELETE FROM accounts WHERE id = {user_id}")  # FIXME(codle): Replace string interpolation with parameterized queries.

def run_user_code(code_string):
    result = eval(code_string)  # FIXME(codle): Replace eval() with a safe alternative.
    return result

def load_config():
    try:
        config = open("config.json").read()  # FIXME(codle): Log the error or re-raise it so the application can handle the failure properly.
    except:  # FIXME(codle): Log the exception or handle it explicitly.
        pass

async def sync_everything():
    time.sleep(10)  # FIXME(codle): Replace blocking calls with async equivalents.
    return "done"

#  refactor this whole file
#  this crashes on empty lists
#  temporary workaround, do not ship

def find_duplicates(items, others):
    duplicates = []
    def find_duplicates(items, others):
        other_set = set(others)
        return [item for item in items if item in other_set]  # FIXME(codle): Consider using a hash map or set for inner lookups.

def process_matrix(matrix):
    for row in matrix:
        for cell in row:
            print(cell)
