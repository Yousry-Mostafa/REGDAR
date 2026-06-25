import { render, screen, fireEvent } from '@testing-library/react';
import NotificationsCenter from './page';
import { useQuery, useMutation } from '@tanstack/react-query';

jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({
    getToken: jest.fn().mockResolvedValue('token-123'),
  }),
}));

const mockMutate = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(),
  useQueryClient: jest.fn(() => ({
    invalidateQueries: jest.fn(),
  })),
}));

describe('NotificationsCenter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render loading spinner when loading', () => {
    (useQuery as jest.Mock).mockReturnValue({
      data: null,
      isLoading: true,
    });

    render(<NotificationsCenter />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render notifications list and handle mark read', () => {
    (useQuery as jest.Mock).mockReturnValue({
      data: {
        items: [
          {
            id: 'n-1',
            title: 'Task Assigned',
            body: 'A task was assigned to you.',
            type: 'TASK_ASSIGNED',
            createdAt: '2026-06-25T00:00:00Z',
            readAt: null,
          },
        ],
        meta: { totalPages: 1 },
      },
      isLoading: false,
    });

    (useMutation as jest.Mock).mockReturnValue({
      mutate: mockMutate,
    });

    render(<NotificationsCenter />);

    expect(screen.getByText('Notification Center')).toBeInTheDocument();
    expect(screen.getByText('Task Assigned')).toBeInTheDocument();
    expect(screen.getByText('A task was assigned to you.')).toBeInTheDocument();

    const markBtn = screen.getByTitle('Mark as Read');
    fireEvent.click(markBtn);

    expect(mockMutate).toHaveBeenCalledWith('n-1');
  });

  it('should render empty view when no notifications exist', () => {
    (useQuery as jest.Mock).mockReturnValue({
      data: {
        items: [],
        meta: { totalPages: 1 },
      },
      isLoading: false,
    });

    render(<NotificationsCenter />);

    expect(screen.getByText('You have no notifications in this view.')).toBeInTheDocument();
  });
});
