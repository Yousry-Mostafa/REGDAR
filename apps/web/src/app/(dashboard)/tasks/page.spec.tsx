import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TasksPage from './page';
import { useQuery } from '@tanstack/react-query';
import { useTasks } from '@/hooks/use-tasks';

jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({
    getToken: jest.fn().mockResolvedValue('token-123'),
    userId: 'user-1',
  }),
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(() => ({
    mutate: jest.fn(),
    mutateAsync: jest.fn(),
  })),
  useQueryClient: jest.fn(() => ({
    cancelQueries: jest.fn(),
    getQueryData: jest.fn(),
    setQueryData: jest.fn(),
    invalidateQueries: jest.fn(),
  })),
}));

jest.mock('@/hooks/use-tasks', () => ({
  useTasks: jest.fn(),
  useUpdateTask: jest.fn(() => ({ mutate: jest.fn(), mutateAsync: jest.fn() })),
  useCreateTask: jest.fn(() => ({ mutate: jest.fn(), mutateAsync: jest.fn() })),
  useDeleteTask: jest.fn(() => ({ mutate: jest.fn(), mutateAsync: jest.fn() })),
}));

describe('TasksPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default mock implementation for queries
    (useQuery as jest.Mock).mockReturnValue({
      data: [],
      refetch: jest.fn(),
    });
  });

  it('should render board headers and task columns', () => {
    (useTasks as jest.Mock).mockReturnValue({
      data: {
        pending: [{ id: 'task-1', title: 'Task 1', description: 'Desc 1', urgency: 'medium', dueDate: '2026-06-25T00:00:00Z', status: 'pending' }],
        in_progress: [],
        completed: [],
        dismissed: [],
      },
      isLoading: false,
    });

    render(<TasksPage />);

    expect(screen.getByText('Remediation Tasks')).toBeInTheDocument();
    expect(screen.getByText('Task 1')).toBeInTheDocument();
    expect(screen.getByText('Desc 1')).toBeInTheDocument();
  });

  it('should open task details panel when clicking on a task card', () => {
    (useTasks as jest.Mock).mockReturnValue({
      data: {
        pending: [{ id: 'task-1', title: 'Task 1', description: 'Desc 1', urgency: 'medium', dueDate: '2026-06-25T00:00:00Z', status: 'pending' }],
        in_progress: [],
        completed: [],
        dismissed: [],
      },
      isLoading: false,
    });

    render(<TasksPage />);

    const card = screen.getByText('Task 1');
    fireEvent.click(card);

    expect(screen.getByText('Task Details')).toBeInTheDocument();
    expect(screen.getByText('ID: task-1')).toBeInTheDocument();
  });
});
