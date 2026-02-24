# Ticket System API

Repository for backend test.

## Requirements

- Node.js
- MySQL server running locally

## Setup

1. clone the repo and install dependencies - npm install
 
2. Create the database system
   - use GUI mysql tool
   - use copy database.txt content in the mysql and run to create a database

3. start the server - npm run dev

## Testing 

### Preparing accounts

1. Create the initial manager account - directly in the database (GUI or CLI)
   - Generate a bcrypt hash for the password.use any online bcrypt generator/utility. Copy the resulting hash string.
     ```base
     INSERT INTO users (name,email,password,role_id)
     VALUES ('Admin','admin@example.com','<copied_hash>',1);
     ```


2. Log in as the manager to obtain a token:

3. Create SUPPORT and USER accounts via the API using the manager token:

4. Obtain tokens for support and user if needed:
 
### Next test apis

- test all apis that exists
