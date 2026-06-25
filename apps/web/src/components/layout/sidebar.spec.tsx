import { render, screen } from '@testing-library/react';
import Sidebar from './sidebar';
import { useQuery } from '@tanstack/react-query';

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({
    getToken: jest.fn().mockResolvedValue('token-123'),
  }),
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: jest.fn(),
}));

describe('Sidebar Layout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render core navigation links', () => {
    (useQuery as jest.Mock).mockImplementation((config) => {
      if (config.queryKey[0] === 'userProfile') {
        return {
          data: {
            role: 'member',
            org: { name: 'My Org', plan: 'free' },
          },
        };
      }
      if (config.queryKey[0] === 'unread-notifications-count') {
        return {
          data: { count: 0 },
        };
      }
      return { data: null };
    });

    render(<Sidebar />);

    expect(screen.getByText('Regdar')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Regulations')).toBeInTheDocument();
    expect(screen.getByText('Documents')).toBeInTheDocument();
    expect(screen.getByText('My Org')).toBeInTheDocument();
    expect(screen.getByText(/free\s+plan/i)).toBeInTheDocument();

    // Verify admin links are hidden
    expect(screen.queryByText('Team Members')).not.toBeInTheDocument();
    expect(screen.queryByText('Audit Logs')).not.toBeInTheDocument();
  });

  it('should render admin features if user is admin', () => {
    (useQuery as jest.Mock).mockImplementation((config) => {
      if (config.queryKey[0] === 'userProfile') {
        return {
          data: {
            role: 'admin',
            org: { name: 'Admin Org', plan: 'enterprise' },
          },
        };
      }
      if (config.queryKey[0] === 'unread-notifications-count') {
        return {
          data: { count: 5 },
        };
      }
      return { data: null };
    });

    render(<Sidebar />);

    expect(screen.getByText('Team Members')).toBeInTheDocument();
    expect(screen.getByText('Audit Logs')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument(); // unread badge count
  });
});
