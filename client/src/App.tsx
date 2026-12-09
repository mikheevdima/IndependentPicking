import { Navigate, Route, Routes } from 'react-router-dom';
import { HttpDataSource } from './data/HttpDataSource';
import { QueueProvider } from './data/QueueContext';
import { AttentionScreen } from './screens/Attention';
import { TaskListScreen } from './screens/TaskList';
import { PickWindow } from './screens/PickWindow';

const dataSource = new HttpDataSource(import.meta.env.VITE_API_BASE_URL ?? '');

export function App() {
  return (
    <QueueProvider ds={dataSource}>
      <Routes>
        <Route path="/" element={<TaskListScreen ds={dataSource} />} />
        <Route path="/pick/:taskId" element={<PickWindow ds={dataSource} />} />
        <Route path="/attention" element={<AttentionScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </QueueProvider>
  );
}