Mindful Moments



Mindful Moments is a full-stack web application designed to support dementia care and informal caregiving through everyday digital tools, cognitive support workflows, and intelligent assistance (mindfulIntelligence).



Tech Stack



Frontend (/client)



React – Component-based user interface



Vite – Fast development server and production bundler



Backend (/server)



Node.js \& Express – REST API and route modules



SQLite (better-sqlite3) – Lightweight relational database and schema initialization



JSON Web Tokens (JWT) – Authentication middleware and protected routes



mindfulIntelligence Service – Core intelligent care/assistance logic



Project Structure



dementia/

├── client/          # React + Vite frontend

│   ├── dist/        # Production build output

│   ├── index.html   # Entry HTML

│   └── src/         # React components and assets

└── server/          # Express backend, DB initialization, auth \& services





Getting Started



Prerequisites



Node.js (v18 or higher recommended)



npm (included with Node.js)



1\. Clone the Repository



git clone https://github.com/punit35/MindfulMoments.git

cd MindfulMoments





2\. Install \& Run the Backend Server



cd server

npm install

npm start





(The server will initialize the SQLite database automatically on startup.)



3\. Install \& Run the Frontend Client



Open a new terminal window:



cd client

npm install

npm run dev





The Vite development server will print the local URL (typically http://localhost:5173) where you can view the application.



4\. Production Build



To generate an optimized production build for the frontend:



cd client

npm run build





&#x20;References



Kiselica, A. M., Hermann, G. E., and M. K. Scullin. Technology that CARES: Enhancing dementia care through everyday technologies. PubMed Central (PMC), 2024, https://pmc.ncbi.nlm.nih.gov/articles/PMC11667529/.



Di Lorito, C., Bosco, A., Rai, H., Craven, M., McNally, D., Todd, C., Booth, V., Cowley, A., Howe, L., and R. H. Harwood. A systematic literature review and meta-analysis on digital health interventions for people living with dementia and Mild Cognitive Impairment. International Journal of Geriatric Psychiatry, 37(6), 2022, https://pmc.ncbi.nlm.nih.gov/articles/PMC9321868/.



Ye, B., Chu, C. H., Bayat, S., Babineau, J., How, T.-V., and A. Mihailidis. Researched Apps Used in Dementia Care for People Living With Dementia and Their Informal Caregivers: Systematic Review on App Features, Security, and Usability. Journal of Medical Internet Research, 25, e46188, 2023, https://pmc.ncbi.nlm.nih.gov/articles/PMC10603562/.



React Documentation, https://react.dev/.



Vite Documentation, https://vite.dev/.



Express Documentation, https://expressjs.com/.



SQLite Documentation, https://www.sqlite.org/docs.html.



JSON Web Token Introduction, https://jwt.io/introduction.



better-sqlite3 Documentation, https://github.com/WiseLibs/better-sqlite3.

