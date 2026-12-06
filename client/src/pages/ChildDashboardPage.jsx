import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import AssignedTasks from '../components/AssignedTasks';
import ObservationList from '../components/ObservationList';
import TaskForm from '../components/TaskForm';

// Child profile and weekly dashboard for the parent and linked specialists
// (assignment Appendix A.2 and A.4). The backend checks every request again,
// so an unlinked specialist who opens this address sees only an error.
export default function ChildDashboardPage() {
  const { childId } = useParams();
  const { user } = useAuth();
  const isParent = user.role === 'parent';
  const base = isParent ? '/parent' : '/specialist';
  const backLink = isParent ? { to: '/parent', label: 'Your children' } : { to: '/specialist/children', label: 'My children' };

  const [child, setChild] = useState(null);
  const [error, setError] = useState('');
  const [taskVersion, setTaskVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');

    api.get('/children')
      .then((children) => {
        if (!active) return;
        const found = children.find((item) => String(item.id) === String(childId));
        if (found) setChild(found);
        else setError('You do not have access to this child.');
      })
      .catch((err) => { if (active) setError(err.message); });

    return () => { active = false; };
  }, [childId]);

  if (error) {
    return (
      <section className="card">
        <Link className="m2-back" to={backLink.to}>← {backLink.label}</Link>
        <p className="form-error" role="alert">{error}</p>
      </section>
    );
  }

  return (
    <section className="dashboard">
      <Link className="m2-back" to={backLink.to}>← {backLink.label}</Link>
      <h1>{child ? child.name : 'Child'}</h1>
      <p className="muted">Child profile and weekly dashboard</p>

      <nav className="dashboard-links" aria-label="Child pages">
        <Link to={`${base}/children/${childId}/schedule`}>Weekly schedule</Link>
        <Link to={`${base}/children/${childId}/documents`}>Documents</Link>
        {isParent && <Link to={`/parent/children/${childId}/specialists`}>Linked specialists</Link>}
      </nav>

      <div className="dashboard-grid">
        <section className="card" aria-labelledby="tasks-title">
          <h2 id="tasks-title">Tasks</h2>
          <TaskForm childId={childId} onCreated={() => setTaskVersion((version) => version + 1)} />
          <AssignedTasks key={taskVersion} childId={childId} />
        </section>

        <ObservationList childId={childId} />
      </div>
    </section>
  );
}
