# Project Management Plan (PMP)

> The purpose of this PMP is to practice planning and tracking work in Jira. Keep it short: most of the content is a summary of what you set up in Jira.
> Keep this file at `docs/PMP.md`. Each section is one Jira epic (PMP-1 … PMP-6); mark the epic Done when the section is complete.
> Save screenshots in `docs/img/`.

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 6 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Mid-term evaluation (Week 8 / 9) |
| PMP-4 | Progress review: v0.2 | Week 10 |
| PMP-5 | Progress review: final (v1.0) | Final evaluation |
| PMP-6 | Retrospective | Final evaluation |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** Hive is a web-based decision support platform where parents and linked specialists share a child's weekly schedule, tasks and observations, with a role-based AI summary that supports decisions but never makes them.  
**Jira project key:** HIVE  
**Jira board link:** https://oykuilbas.atlassian.net/jira/software/projects/HIVE/boards/2  

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Öykü İlbaş | öykü ilbaş / oykuilbas | Project Manager, Developer, Tester |
| Muhammed Fatih Karagöz | Muhammed Fatih Karagöz / muhammedfatihkaragoz | Developer, Tester |
| Elif Beliz Özçimen | Elif Beliz Özçimen / belizozc | Developer, Tester |

---

## PMP-2. Plan

### Work Packages (Epics)

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| M1 – Login and roles | Muhammed Fatih Karagöz | 7 | Sprint 2, Sprint 4 |
| M2 – Linking specialists | Elif Beliz Özçimen | 8 | Sprint 2, Sprint 3 |
| M3 – Weekly schedule | Öykü İlbaş | 7 | Sprint 2, Sprint 4 |
| M4 – Tasks | Öykü İlbaş | 14 | Sprint 1, Sprint 2 |
| M5 – Specialist entries | Muhammed Fatih Karagöz | 5 | Sprint 3, Sprint 4 |
| M6 – Documents | Elif Beliz Özçimen | 5 | Sprint 3, Sprint 4 |
| M7 – Weekly statistics | Elif Beliz Özçimen | 4 | Sprint 3, Sprint 4 |
| M8 – Role-based AI summary | Muhammed Fatih Karagöz | 8 | Sprint 3 |

M4 includes the 5 walking skeleton tasks. Unit and API test tasks are planned in the same sprint as the module they test. Each end-to-end test task is planned for the sprint in which the assignment requires it: Flow 1 (M4) in Sprint 2, Flow 2 (M2) and Flow 3 (M8) in Sprint 3, and the end-to-end tests of M1, M3, M5, M6 and M7 in Sprint 4.

Documentation work is tracked in two additional epics: SRS (12 tasks) and DESIGN (13 tasks). Their first versions are planned in Sprint 1. Tasks for their final versions (Week 10) will be added to Sprint 3 at the start of that sprint.

### Sprint Plan

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | 4–6 | Set up Jira and the repository, complete PMP-1 and PMP-2, prepare the first SRS and SDD, and connect the database, API and frontend through a walking skeleton | Walking skeleton (v0.0), Week 6 |
| Sprint 2 | 7–8 | Implement M1–M4 (login, specialist links, weekly schedule, tasks) with their unit and API tests, and run the first end-to-end test (Flow 1) in CI | Release v0.1, mid-term |
| Sprint 3 | 9–10 | Implement M5–M8 (observations, documents, statistics, AI summary), add the Flow 2 and Flow 3 end-to-end tests so that all 3 critical flow tests pass in CI, reach at least 40% branch coverage, and finalize the SRS and SDD | Release v0.2, Week 10 |
| Sprint 4 | 11–12 | Add the end-to-end tests of M1, M3, M5, M6 and M7 so that each of M1–M8 has at least one passing end-to-end test in CI, reach at least 60% branch coverage, fix defects, and prepare the final report and demo | Release v1.0, final |

---

## PMP-3. Progress Review: Mid-term (v0.1)

**Jira board screenshot:**  
<img width="1495" height="848" alt="Ekran görüntüsü 2026-11-15 200125" src="https://github.com/user-attachments/assets/fda82318-3e0f-47c4-b21a-541c43e79485" />


| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | Authentication, role-based access and initial tests for v0.1 | Done |
| M2 – Linking specialists | Specialist linking and access control for v0.1 | Done |
| M3 – Weekly schedule | Weekly events, schedule navigation and API tests for v0.1 | Done |
| M4 – Tasks | Task management, API tests and Flow 1 E2E test for v0.1 | Done |
| M5 – Specialist entries | Planned for Sprint 3 and Sprint 4 | Not started |
| M6 – Documents | Planned for Sprint 3 and Sprint 4 | Not started |
| M7 – Weekly statistics | Planned for Sprint 3 and Sprint 4 | Not started |
| M8 – Role-based AI summary | Planned for Sprint 3 | Not started |


**Changes to the plan (if any):**


Sprint 1 was not started in Jira. Sprint 2 was started later than originally planned, on November 15, 2026. The Jira board was updated to reflect the actual project progress.


HIVE-87 (Flow 1 E2E test: parent assigns a task, child completes it) was merged and runs in GitHub CI on every pull request, together with 61 API tests. M1–M4 are complete for release v0.1. The original project scope and team responsibilities remain unchanged.



## PMP-4. Progress Review: v0.2

**Jira board screenshot:**  
![Sprint 3 in Jira, 6–8 December 2026](img/pmp4-board.png)

At the time of this screenshot, 25 of the 26 Sprint 3 tickets were Done. Only HIVE-24 (this progress review) was In Progress.

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | Completed in v0.1; its end-to-end test is planned for Sprint 4 | Done |
| M2 – Linking specialists | Flow 2 end-to-end test: unlinking removes access (HIVE-66) | Done |
| M3 – Weekly schedule | Completed in v0.1; its end-to-end test is planned for Sprint 4 | Done |
| M4 – Tasks | Fixed development areas and required due date (FR-M4-02, FR-M4-03); unprotected walking-skeleton endpoint removed | Done |
| M5 – Specialist entries | Observations table and endpoints, editing with the "edited" mark, list and form, API tests (HIVE-88 … HIVE-91) | Done |
| M6 – Documents | Upload with type and size check, list, view and download, documents page, API tests (HIVE-93 … HIVE-96) | Done |
| M7 – Weekly statistics | calculateWeeklyStats with unit tests, endpoint, statistics component (HIVE-98 … HIVE-100) | Done |
| M8 – Role-based AI summary | AI module with Gemini client and mock mode, prompts, summary and feedback endpoints, panel, error message, API tests, Flow 3 end-to-end test (HIVE-102 … HIVE-109) | Done |

**Changes to the plan (if any):**

- Sprint 3 (planned for 23 November – 6 December) was started in Jira late, on 6 December 2026, after the exam week, as Sprint 1 had been. Its end date was moved to 8 December. To avoid this again, Sprint 4 is started on its first day.
- The tasks for the final SRS and SDD (HIVE-113, HIVE-114) were added to Sprint 3, as planned in PMP-2, and assigned to Muhammed Fatih Karagöz. Three more tasks (HIVE-110 … HIVE-112) came from our own review of v0.1: removing the walking-skeleton endpoint `GET /api/tasks` (it returned every child's tasks to any logged-in user), enforcing the fixed development areas and the due date of tasks, and running the coverage report in CI with a 40% branch threshold.
- All three critical flows passed in CI: Flow 1 (HIVE-87), Flow 2 (HIVE-66) and Flow 3 (HIVE-109). The [v0.2 CI run](https://github.com/oykuilbas/hive-grup-projesi/actions/runs/47659367252) recorded 87.89% backend branch coverage and 155 passing server tests.
- Sprint 4 runs from 9 to 20 December and ends with release v1.0.

---

## PMP-5. Progress Review: Final (v1.0)

**Jira board screenshot:**  
![Sprint 4 in Jira, 9–20 December 2026](img/pmp5-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | End-to-end test: each role logs in to its own screen, cannot open another role's screen and can log out; a wrong password is rejected (HIVE-58) | Done |
| M2 – Linking specialists | Completed in v0.2, with the Flow 2 end-to-end test (HIVE-66) | Done |
| M3 – Weekly schedule | End-to-end test: the parent adds events and the parent and the child see them in the weekly view, ordered by time (HIVE-73) | Done |
| M4 – Tasks | Completed in v0.1, with the Flow 1 end-to-end test (HIVE-87); CI branch coverage threshold raised to 60% | Done |
| M5 – Specialist entries | End-to-end test: a linked specialist adds and edits an observation, and the parent sees it with the "edited" label (HIVE-92) | Done |
| M6 – Documents | End-to-end test: the parent uploads a PDF, and the linked teacher views and downloads the same file (HIVE-97) | Done |
| M7 – Weekly statistics | End-to-end test: the linked teacher sees the weekly statistics, which update when a task is added (HIVE-101) | Done |
| M8 – Role-based AI summary | Completed in v0.2, with the Flow 3 end-to-end test (HIVE-109) | Done |

**Changes to the plan (if any):**

- Sprint 4 started on its first day, as planned in PMP-4: Jira started it automatically on 9 December 2026.
- The end-to-end tests of M1, M3, M5, M6 and M7 were added. Together with Flow 1, Flow 2 and Flow 3, each of M1–M8 now has at least one end-to-end test, and all 11 end-to-end tests (8 files) pass in CI.
- Writing the M3 end-to-end test showed a defect: the child's weekly schedule page existed, but the child's home page had no link to it (FR-M3-05). A "My weekly schedule" link was added in HIVE-73.
- The branch coverage threshold in CI was raised from 40% to 60%, as planned for v1.0 in PMP-2. Backend branch coverage is 87.89% with 155 passing server tests.

---

## PMP-6. Retrospective

- What worked well in using Jira:
  - Each module was split into small tickets (one endpoint, one screen or one test). Each ticket had its own branch and pull request, with the ticket key at the start of the branch name and the commit messages, so Jira showed the code of each ticket in its Development panel and the board showed who was working on what.
  - Pull requests were approved by the other members and had to pass CI before they were merged, so each of us also read the others' code.
  - The sprint goals in Jira followed the release plan in PMP-2, so at each progress review (PMP-3, PMP-4, PMP-5) we could compare the board with the plan.
- What we would do differently:
  - Start every sprint on its first day. Sprint 1 was never started and Sprint 3 was started on its last day, so for weeks the board did not show our real progress. In Sprint 4 we let Jira start the sprint automatically, and it started on time.
  - Record dependencies between tickets in Jira (for example with "blocks" links). Some tickets could only start after another member's ticket was merged, and we agreed on this order only in our group chat.
  - Keep the ticket key in every merge commit and delete each branch after merging. A few merge commits were created without the key, so they did not appear in Jira, and several merged branches stayed in the repository.
  - Plan the end-to-end test of each module in the same sprint as the module. The M3 test was written in the last sprint and found a missing link on the child's screen that had been there since v0.1.
