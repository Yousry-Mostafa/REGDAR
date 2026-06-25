import { render, screen, fireEvent } from '@testing-library/react';
import ExecutiveDashboard from './page';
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

describe('ExecutiveDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render loading spinner when loading stats', () => {
    (useQuery as jest.Mock).mockReturnValue({
      data: null,
      isLoading: true,
    });

    render(<ExecutiveDashboard />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render executive KPI values when loaded', () => {
    (useQuery as jest.Mock).mockImplementation((config) => {
      if (config.queryKey[0] === 'executive-stats') {
        return {
          data: {
            complianceScore: 88,
            approvedAssessments: 8,
            pendingAssessments: 1,
            slaBreaches: 2,
            escalations: 0,
            criticalTasks: 3,
            documentCount: 12,
            totalAssessments: 9,
            rejectedAssessments: 0,
            complianceTrend: [{ week: 'W1', score: 85 }, { week: 'W2', score: 88 }],
            reportStats: { total: 4 },
          },
          isLoading: false,
        };
      }
      if (config.queryKey[0] === 'reports-history') {
        return {
          data: [
            { id: 'rep-1', type: 'COMPLIANCE_SUMMARY', status: 'completed', startedAt: '2026-06-25T00:00:00Z', fileUrl: 'http://pdf.url' },
          ],
          isLoading: false,
        };
      }
      return { data: null, isLoading: false };
    });

    (useMutation as jest.Mock).mockReturnValue({
      mutate: mockMutate,
    });

    render(<ExecutiveDashboard />);

    expect(screen.getByText('Executive Compliance Suite')).toBeInTheDocument();
    expect(screen.getAllByText('88%')[0]).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getAllByText('0')[0]).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Compliance Summary')).toBeInTheDocument();

    const generateBtn = screen.getByText('Queue Report Run');
    fireEvent.click(generateBtn);

    expect(mockMutate).toHaveBeenCalledWith('COMPLIANCE_SUMMARY');
  });

  it('should show error screen if stats loading fails', () => {
    (useQuery as jest.Mock).mockImplementation((config) => {
      if (config.queryKey[0] === 'executive-stats') {
        return {
          data: null,
          isLoading: false,
          error: new Error('Network Error'),
        };
      }
      return { data: [], isLoading: false };
    });

    render(<ExecutiveDashboard />);

    expect(screen.getByText('Failed to load Executive Analytics')).toBeInTheDocument();
  });
});
