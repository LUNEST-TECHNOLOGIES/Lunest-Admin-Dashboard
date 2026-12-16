import React, { useState, useEffect, useMemo } from 'react';
import { MdSearch, MdTune, MdArrowBack, MdArrowForward, MdMoreVert, MdPerson } from 'react-icons/md';
import { Users, User, ShieldCheck, ShieldAlert, Building2, UserCheck } from 'lucide-react';
import { resolveImageUrl } from '../../../../utils/imageUtils';
import StatsCard from '../../StatsCard';
import BanUserModal from './BanUserModal';
import FlagUserModal from './FlagUserModal';
import ApproveHostModal from './ApproveHostModal';
import RejectHostModal from './RejectHostModal';
import ViewHostApplicationModal from './ViewHostApplicationModal';
import DeactivateUserModal from './DeactivateUserModal';
import ViewUserModal from './ViewUserModal';
import RestrictBookingModal from './RestrictBookingModal';
import DeletionRequestsModal from './DeletionRequestsModal';
import { getUsers, banUser, unbanUser, approveHostApplication, rejectHostApplication, revokeHostAccess, sendKycReminder, toggleUserBooking, toggleUserWhitelist } from '../../../../services/adminService';

const UsersManagement = () => {
  const [activeTab, setActiveTab] = useState('all');
  const [deletionOnly, setDeletionOnly] = useState(false);
  const [deletionReview, setDeletionReview] = useState(null); // null | { focusUserId }
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [showBanModal, setShowBanModal] = useState(false);
  const [showFlagModal, setShowFlagModal] = useState(false);
  const [showApproveHostModal, setShowApproveHostModal] = useState(false);
  const [showRejectHostModal, setShowRejectHostModal] = useState(false);
  const [showViewApplicationModal, setShowViewApplicationModal] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [showViewUserModal, setShowViewUserModal] = useState(false);
  const [showRestrictBookingModal, setShowRestrictBookingModal] = useState(false);
  const [bookingActionLoading, setBookingActionLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sendingKycId, setSendingKycId] = useState(null);
  const [kycToast, setKycToast] = useState(null);
  const [sortBy, setSortBy] = useState('earnings'); // Sort by host earnings by default to track highest earning host
  const [sortOrder, setSortOrder] = useState('desc'); // Descending order (highest first) by default
  const [statusFilter, setStatusFilter] = useState('All');
  const [subscriptionFilter, setSubscriptionFilter] = useState('All');
  const [kycFilter, setKycFilter] = useState('All');
  const [hostAppFilter, setHostAppFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const handleSendKycReminder = async (user) => {
    if (!user || !user.id) return;
    setSendingKycId(user.id);
    try {
      await sendKycReminder(user.id);
      setKycToast({
        type: 'success',
        message: `KYC verification reminder email sent to ${user.name} (${user.email})!`
      });
      setTimeout(() => setKycToast(null), 5000);
    } catch (err) {
      console.error('Error sending KYC reminder:', err);
      setKycToast({
        type: 'error',
        message: err?.response?.data?.message || err?.message || 'Failed to send KYC reminder email'
      });
      setTimeout(() => setKycToast(null), 5000);
    } finally {
      setSendingKycId(null);
    }
  };

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  // Format currency with 2 decimal places
  const formatCurrency = (amount) => {
    if (!amount) return '₦0.00';
    // Remove ₦ and any formatting
    const numericAmount = parseFloat(amount.toString().replace(/[₦,]/g, ''));
    return `₦${numericAmount.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  };

  // Fetch users from backend on mount or date filters change
  useEffect(() => {
    fetchUsers();
  }, [startDate, endDate]);

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const filters = {};
      if (startDate) filters.startDate = startDate;
      if (endDate) filters.endDate = endDate;
      
      const response = await getUsers(filters);
      console.log('Users response:', response);
      
      // Transform backend data to match UI format
      const backendUsers = response.body || response.data || [];
      const transformedUsers = backendUsers.map((user, index) => {
        // Ensure id is a string (MongoDB ObjectId to string)
        const userId = user._id ? user._id.toString() : (user.id ? user.id.toString() : null);
        console.log(`User ${user.fullName}: id=${userId}, _id=${user._id}, active=${user.active}`);
        
        return {
          id: userId,
          name: user.fullName || 'Unknown User',
          email: user.emailAddress || user.email || 'N/A',
          avatar: user.avatar || null,
          phone: user.phoneNumber || user.phone || 'N/A',
          walletId: user.userID || `LNT${String(index + 1).padStart(7, '0')}`, // User ID starts with LNT
          role: mapUserRole(user.userType),
          subscription: user.subscription || 'Free',
          bookings: user.bookingsCount || 0,
          walletBalance: user.walletBalance || 0,
          hostEarnings: user.hostEarnings || 0,
          status: user.active !== false ? 'Active' : 'Banned', // Default to Active if undefined
          lastActivity: formatLastActivity(user.updatedAt || user.createdAt),
          rawUserType: user.userType,
          verified: user.verified,
          createdAt: user.createdAt,
          hostApplicationStatus: user.hostApplicationStatus || 'NONE',
          kycStatus: user.kycStatus || 'NONE',
          canBook: user.canBook !== false,
          deletionRequestedAt: user.deletionRequestedAt,
          bookingRestrictedReason: user.bookingRestrictedReason || null,
          bookingWhitelisted: user.bookingWhitelisted === true,
          nin: user.nin || user.kycData?.documentNumber || user.idNumber || user.kycData?.decision?.id_verifications?.[0]?.document_number || user.kycData?.webhookPayload?.decision?.id_verifications?.[0]?.document_number || null,
        };
      });
      
      setUsers(transformedUsers);
    } catch (err) {
      console.error('Error fetching users:', err);
      setError('Failed to load users. Please try again.');
      // Fall back to empty list
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  // Helper functions
  const mapUserRole = (userType) => {
    const roleMap = {
      'GUEST': 'Guests',
      'HOST': 'Host',
      'ADMIN': 'Admin',
      'SUPERADMIN': 'Super Admin',
    };
    return roleMap[userType] || userType || 'Guests';
  };

  const formatLastActivity = (dateString) => {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      month: 'long', 
      day: 'numeric', 
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true 
    });
  };
  const getSubscriptionColor = (subscription) => {
    switch (subscription) {
      case 'Basic':
        return 'outline-green-700 text-green-700';
      case 'Premium':
        return 'outline-orange-600 text-orange-600';
      case 'Free':
        return 'outline-black text-black';
      case 'N/A':
        return 'outline-neutral-500 text-neutral-500';
      default:
        return 'outline-black text-black';
    }
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'Host':
        return 'bg-indigo-50 text-indigo-700 border-indigo-100';
      case 'Guests':
        return 'bg-emerald-50 text-emerald-700 border-emerald-100';
      case 'Admin':
      case 'Super Admin':
        return 'bg-purple-50 text-purple-700 border-purple-100';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-100';
    }
  };

  // Compute Real-time User Statistics
  const statsMetrics = useMemo(() => {
    const totalUsers = users.length;
    const hostUsers = users.filter(u => u.role === 'Host' || u.rawUserType === 'HOST').length;
    const guestUsers = users.filter(u => u.role === 'Guests' || u.rawUserType === 'GUEST').length;
    const verifiedUsers = users.filter(u => u.verified === true || ['VERIFIED', 'APPROVED'].includes((u.kycStatus || '').toUpperCase())).length;
    const unverifiedUsers = users.filter(u => u.verified !== true && !['VERIFIED', 'APPROVED'].includes((u.kycStatus || '').toUpperCase())).length;
    const pendingHosts = users.filter(u => u.hostApplicationStatus === 'PENDING').length;

    return {
      totalUsers,
      hostUsers,
      guestUsers,
      verifiedUsers,
      unverifiedUsers,
      pendingHosts
    };
  }, [users]);

  const filteredUsers = users.filter(user => {
    if (deletionOnly && !user.deletionRequestedAt) return false;
    // Filter by tab (role or verification)
    let roleMatch = true;
    if (activeTab === 'hosts') {
      roleMatch = user.role === 'Host' || user.rawUserType === 'HOST';
    } else if (activeTab === 'guests') {
      roleMatch = user.role === 'Guests' || user.rawUserType === 'GUEST';
    } else if (activeTab === 'verified') {
      roleMatch = user.verified === true || ['VERIFIED', 'APPROVED'].includes((user.kycStatus || '').toUpperCase());
    } else if (activeTab === 'unverified') {
      roleMatch = user.verified !== true && !['VERIFIED', 'APPROVED'].includes((user.kycStatus || '').toUpperCase());
    } else if (activeTab === 'pending-hosts') {
      roleMatch = user.hostApplicationStatus === 'PENDING';
    }

    // Filter by status dropdown selection
    let statusMatch = true;
    if (statusFilter !== 'All') {
      statusMatch = user.status === statusFilter;
    }

    // Filter by subscription dropdown selection
    let subscriptionMatch = true;
    if (subscriptionFilter !== 'All') {
      subscriptionMatch = user.subscription === subscriptionFilter;
    }

    // Filter by KYC status dropdown selection
    let kycMatch = true;
    if (kycFilter !== 'All') {
      kycMatch = user.kycStatus === kycFilter;
    }

    // Filter by Host Application status dropdown selection
    let hostAppMatch = true;
    if (hostAppFilter !== 'All') {
      hostAppMatch = user.hostApplicationStatus === hostAppFilter;
    }

    // Smart tokenized search matching
    const searchTerms = searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const searchMatch = searchTerms.every(term => {
      return (
        (user.name && user.name.toLowerCase().includes(term)) ||
        (user.email && user.email.toLowerCase().includes(term)) ||
        (user.walletId && user.walletId.toLowerCase().includes(term)) ||
        (user.phone && user.phone.toLowerCase().includes(term)) ||
        (user.role && user.role.toLowerCase().includes(term)) ||
        (user.status && user.status.toLowerCase().includes(term)) ||
        (user.subscription && user.subscription.toLowerCase().includes(term)) ||
        (user.kycStatus && user.kycStatus.toLowerCase().includes(term)) ||
        (user.hostApplicationStatus && user.hostApplicationStatus.toLowerCase().includes(term))
      );
    });

    return roleMatch && statusMatch && subscriptionMatch && kycMatch && hostAppMatch && searchMatch;
  });

  const totalFilteredEarnings = filteredUsers.reduce((sum, user) => {
    return sum + (user.hostEarnings || 0);
  }, 0);

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    let comparison = 0;
    if (sortBy === 'earnings') {
      comparison = (a.hostEarnings || 0) - (b.hostEarnings || 0);
    } else if (sortBy === 'bookings') {
      comparison = (a.bookings || 0) - (b.bookings || 0);
    } else if (sortBy === 'wallet') {
      comparison = (a.walletBalance || 0) - (b.walletBalance || 0);
    } else {
      comparison = a.name.localeCompare(b.name);
    }
    return sortOrder === 'asc' ? comparison : -comparison;
  });

  const totalPages = Math.ceil(sortedUsers.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedUsers = sortedUsers.slice(startIndex, startIndex + itemsPerPage);

  // Handle ban user
  const handleBanUser = async (userId, reason) => {
    try {
      await banUser(userId, reason);
      await fetchUsers(); // Refresh list
    } catch (err) {
      console.error('Error banning user:', err);
    }
  };

  // Handle unban user
  const handleUnbanUser = async (userId) => {
    try {
      await unbanUser(userId);
      await fetchUsers(); // Refresh list
    } catch (err) {
      console.error('Error unbanning user:', err);
    }
  };

  // Handle restrict / restore booking privileges
  const handleConfirmRestrictBooking = async (user, canBook, reason) => {
    try {
      setBookingActionLoading(true);
      await toggleUserBooking(user.id, canBook, reason);
      setShowRestrictBookingModal(false);
      await fetchUsers();
    } catch (err) {
      console.error('Failed to toggle booking privilege:', err);
      alert('Failed to update booking privilege.');
    } finally {
      setBookingActionLoading(false);
    }
  };

  // Handle toggle user booking whitelist
  const handleToggleUserWhitelist = async (user) => {
    try {
      const targetStatus = !user.bookingWhitelisted;
      await toggleUserWhitelist(user.id, targetStatus);
      await fetchUsers();
    } catch (err) {
      console.error('Failed to toggle whitelist:', err);
      alert('Failed to update whitelist status.');
    }
  };

  // Handle approve host application
  const handleApproveHost = async (userId) => {
    try {
      await approveHostApplication(userId);
      await fetchUsers(); // Refresh list
    } catch (err) {
      console.error('Error approving host:', err);
      throw err;
    }
  };

  // Handle reject host application
  const handleRejectHost = async (userId, reason) => {
    try {
      await rejectHostApplication(userId, reason);
      await fetchUsers(); // Refresh list
    } catch (err) {
      console.error('Error rejecting host:', err);
      throw err;
    }
  };

  const handleRevokeHostAccess = async (user) => {
    const reason = window.prompt(`Reason for revoking host access from ${user.name}:`);
    if (reason === null) return;
    try {
      await revokeHostAccess(user.id, reason);
      await fetchUsers();
    } catch (err) {
      console.error('Error revoking host access:', err);
      window.alert(err.response?.data?.message || 'Unable to revoke host access.');
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-[1428px] h-auto relative bg-white rounded-lg flex justify-center items-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-900 mx-auto mb-4"></div>
          <p className="text-slate-600 font-aeonik">Loading users...</p>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'all', label: 'All Users', count: statsMetrics.totalUsers },
    { id: 'hosts', label: 'Hosts', count: statsMetrics.hostUsers },
    { id: 'guests', label: 'Guests', count: statsMetrics.guestUsers },
    { id: 'verified', label: 'Verified Users', count: statsMetrics.verifiedUsers },
    { id: 'unverified', label: 'Unverified Users', count: statsMetrics.unverifiedUsers },
    { id: 'pending-hosts', label: 'Pending Hosts', count: statsMetrics.pendingHosts, isPending: true },
  ];

  return (
    <div className="p-4 sm:p-6 bg-slate-50 min-h-screen font-inter relative">
      {/* 5 User Management Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4 mb-6">
        <StatsCard
          icon={<Users className="w-5 h-5 text-indigo-600" />}
          label="Total Users"
          value={statsMetrics.totalUsers}
          description="Registered accounts"
          bgColor="indigo"
          iconColor="indigo"
          active={activeTab === 'all'}
          onClick={() => {
            setActiveTab('all');
            setCurrentPage(1);
          }}
        />
        <StatsCard
          icon={<Building2 className="w-5 h-5 text-violet-600" />}
          label="Host Users"
          value={statsMetrics.hostUsers}
          description="Property & stay hosts"
          bgColor="violet"
          iconColor="violet"
          active={activeTab === 'hosts'}
          onClick={() => {
            setActiveTab('hosts');
            setCurrentPage(1);
          }}
        />
        <StatsCard
          icon={<User className="w-5 h-5 text-emerald-600" />}
          label="Guest Users"
          value={statsMetrics.guestUsers}
          description="Booking travelers"
          bgColor="green"
          iconColor="green"
          active={activeTab === 'guests'}
          onClick={() => {
            setActiveTab('guests');
            setCurrentPage(1);
          }}
        />
        <StatsCard
          icon={<ShieldCheck className="w-5 h-5 text-teal-600" />}
          label="Verified Users"
          value={statsMetrics.verifiedUsers}
          description="KYC & identity verified"
          bgColor="blue"
          iconColor="blue"
          active={activeTab === 'verified'}
          onClick={() => {
            setActiveTab('verified');
            setCurrentPage(1);
          }}
        />
        <StatsCard
          icon={<ShieldAlert className="w-5 h-5 text-amber-600" />}
          label="Unverified Users"
          value={statsMetrics.unverifiedUsers}
          description="Pending KYC / unverified"
          bgColor="amber"
          iconColor="orange"
          active={activeTab === 'unverified'}
          onClick={() => {
            setActiveTab('unverified');
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Header - Tabs */}
      <div className="mb-6 max-w-full overflow-x-auto scrollbar-hide">
      <div className="p-1.5 bg-white rounded-xl shadow-sm border border-slate-100 inline-flex flex-nowrap gap-2 transition-all">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setCurrentPage(1);
            }}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`px-2 py-0.5 text-[10px] rounded-full font-extrabold transition-colors ${
              tab.isPending
                ? activeTab === tab.id ? 'bg-orange-500 text-white' : 'bg-orange-100 text-orange-600'
                : activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>
      </div>

      {/* Main Content Container - Removed overflow-hidden to prevent clipping dropdowns */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-100 flex flex-col relative">
        {/* Search and Filter Bar */}
        <div className="p-4 sm:p-6 border-b border-slate-100 space-y-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            {/* Search Input */}
            <div className="relative min-w-0 flex-1">
              <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search user name, email, or ID…"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-inter placeholder-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 md:justify-end">
              <label className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"><input type="checkbox" checked={deletionOnly} onChange={e => { setDeletionOnly(e.target.checked); setCurrentPage(1); }} />Deletion requests</label>
              <button type="button" onClick={() => setDeletionReview({ focusUserId: null })} className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100">Review deletions{users.filter(u => u.deletionRequestedAt).length > 0 ? ` (${users.filter(u => u.deletionRequestedAt).length})` : ''}</button>
              {/* Total Earnings Summary Card */}
            <div className="whitespace-nowrap px-4 py-2 bg-emerald-50 border border-emerald-100 rounded-lg flex items-center gap-2 shadow-sm">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Total Earnings:</span>
              <span className="text-sm font-black text-emerald-600 tabular-nums">
                {formatCurrency(totalFilteredEarnings)}
              </span>
            </div>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-750 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-sm"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Banned">Banned</option>
            </select>
            {/* Subscription Filter */}
            <select
              value={subscriptionFilter}
              onChange={(e) => {
                setSubscriptionFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-750 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-sm"
            >
              <option value="All">All Subscriptions</option>
              <option value="Free">Free</option>
              <option value="Basic">Basic</option>
              <option value="Premium">Premium</option>
            </select>
            {/* KYC Status Filter */}
            <select
              value={kycFilter}
              onChange={(e) => {
                setKycFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-750 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-sm"
            >
              <option value="All">All KYC Statuses</option>
              <option value="NONE">KYC: None</option>
              <option value="PENDING">KYC: Pending</option>
              <option value="VERIFIED">KYC: Verified</option>
              <option value="REJECTED">KYC: Rejected</option>
            </select>
            {/* Host Application Filter */}
            <select
              value={hostAppFilter}
              onChange={(e) => {
                setHostAppFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full min-w-0 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-750 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-sm"
            >
              <option value="All">All Host Applications</option>
              <option value="NONE">Host App: None</option>
              <option value="PENDING">Host App: Pending</option>
              <option value="APPROVED">Host App: Approved</option>
              <option value="REJECTED">Host App: Rejected</option>
            </select>
          </div>

            {/* Date Filters */}
            <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm">
              <span className="text-[10px] font-bold text-slate-500 uppercase">From</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="min-w-0 flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-750 outline-none border-none cursor-pointer"
              />
              <span className="text-[10px] font-bold text-slate-500 uppercase">To</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="min-w-0 flex-1 sm:flex-none bg-transparent text-xs font-semibold text-slate-750 outline-none border-none cursor-pointer"
              />
              {(startDate || endDate) && (
                <button
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                    setCurrentPage(1);
                  }}
                  className="text-xs text-rose-500 font-bold hover:text-rose-700 ml-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

        </div>

        {/* Table Content with Horizontal Scroll */}
        <div className="w-full overflow-x-auto scrollbar-hide">
          <div className="min-w-[1450px]">
            {/* Table Header */}
            <div className="w-full px-6 py-4 bg-indigo-50/50 border-b border-slate-100 flex justify-between items-center gap-4">
              <div className="w-10 flex-shrink-0"></div>
              <div className="flex-1 min-w-[200px] text-xs font-bold text-slate-600 uppercase tracking-wider">User Details</div>
              <div className="w-24 text-xs font-bold text-slate-600 uppercase tracking-wider text-center">Role</div>
              <div className="w-28 text-xs font-bold text-slate-600 uppercase tracking-wider text-center">Subscription</div>
              <div className="w-20 text-xs font-bold text-slate-600 uppercase tracking-wider text-center cursor-pointer select-none hover:text-indigo-600 flex items-center justify-center gap-1 transition-colors" onClick={() => toggleSort('bookings')}>
                <span>Bookings</span>
                {sortBy === 'bookings' && (
                  <span className="text-[10px]">{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
              <div className="w-32 text-xs font-bold text-slate-600 uppercase tracking-wider text-center cursor-pointer select-none hover:text-indigo-600 flex items-center justify-center gap-1 transition-colors" onClick={() => toggleSort('wallet')}>
                <span>Wallet</span>
                {sortBy === 'wallet' && (
                  <span className="text-[10px]">{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
              <div className="w-32 text-xs font-bold text-slate-600 uppercase tracking-wider text-center cursor-pointer select-none hover:text-indigo-600 flex items-center justify-center gap-1 transition-colors" onClick={() => toggleSort('earnings')}>
                <span>Booking Earning</span>
                {sortBy === 'earnings' && (
                  <span className="text-[10px]">{sortOrder === 'asc' ? '▲' : '▼'}</span>
                )}
              </div>
              <div className="w-28 text-xs font-bold text-slate-600 uppercase tracking-wider text-center">KYC Status</div>
              <div className="w-24 text-xs font-bold text-slate-600 uppercase tracking-wider text-center">Status</div>
              <div className="w-40 text-xs font-bold text-slate-600 uppercase tracking-wider">Last Activity</div>
              <div className="w-12 text-xs font-bold text-slate-600 uppercase tracking-wider text-right">Actions</div>
            </div>

            {/* Table Rows */}
            <div className="w-full flex flex-col pb-24">
              {paginatedUsers.map((user, index) => {
                const isLastItems = index >= paginatedUsers.length - 2 && index >= 3;
                
                // Render KYC Status Badge
                const renderKycBadge = () => {
                  const rawKyc = (user.kycStatus || '').toUpperCase();
                  const isVerified = rawKyc === 'VERIFIED' || rawKyc === 'APPROVED' || user.verified === true;
                  
                  if (isVerified) {
                    return (
                      <span className="px-2.5 py-[5px] rounded-[20px] text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                        <svg className="w-3 h-3 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                        Verified
                      </span>
                    );
                  }
                  
                  const isPending = rawKyc === 'PENDING' || rawKyc === 'IN_PROGRESS' || rawKyc === 'SUBMITTED';
                  const isRejected = rawKyc === 'REJECTED' || rawKyc === 'FAILED';
                  
                  return (
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-[4px] rounded-[20px] text-[9px] font-bold uppercase tracking-wider border ${
                        isPending ? 'bg-amber-50 text-amber-700 border-amber-200' :
                        isRejected ? 'bg-rose-50 text-rose-700 border-rose-200' :
                        'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {isPending ? 'Pending' : isRejected ? 'Rejected' : 'Unverified'}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSendKycReminder(user);
                        }}
                        disabled={sendingKycId === user.id}
                        title="Send KYC verification reminder email"
                        className="p-1 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all cursor-pointer border border-blue-200 shadow-xs disabled:opacity-50"
                      >
                        {sendingKycId === user.id ? (
                          <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                          </svg>
                        ) : (
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                        )}
                      </button>
                    </div>
                  );
                };

                return (
                <div
                  key={user.id}
                  className="relative w-full px-6 py-4 border-b border-slate-100 flex items-center hover:bg-slate-50/80 hover:z-50 transition-all gap-4 group"
                >
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full bg-slate-100 flex-shrink-0 flex items-center justify-center overflow-hidden border border-slate-200">
                    {user.avatar ? (
                      <img loading="lazy" decoding="async" src={resolveImageUrl(user.avatar)} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      <MdPerson className="w-6 h-6 text-slate-400" />
                    )}
                  </div>

                  {/* User Details */}
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2">
                      <div className="text-slate-900 text-sm font-bold truncate">
                        {user.name}
                        {user.deletionRequestedAt && <button type="button" onClick={(e) => { e.stopPropagation(); setDeletionReview({ focusUserId: user.id }); }} className="block text-left text-xs font-semibold text-rose-700 underline-offset-2 hover:underline">Deletion requested · {new Date(user.deletionRequestedAt).toLocaleDateString()} · Review</button>}
                      </div>
                      {user.hostApplicationStatus === 'PENDING' && (
                        <span className="px-1.5 py-0.5 bg-amber-50 text-amber-600 text-[10px] font-bold rounded-full border border-amber-100">
                          Pending Host
                        </span>
                      )}
                      {user.bookingWhitelisted && (
                        <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-black rounded-full border border-amber-200 flex items-center gap-1" title="User is Whitelisted for bookings">
                          <span>⭐</span> Whitelisted
                        </span>
                      )}
                      {user.canBook === false && (
                        <span className="px-1.5 py-0.5 bg-rose-50 text-rose-700 text-[10px] font-black rounded-full border border-rose-200 flex items-center gap-1" title={user.bookingRestrictedReason || 'Booking privilege restricted'}>
                          <span>🚫</span> Booking Blocked
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 text-[11px] font-medium truncate max-w-[180px]" title={user.email}>
                      {user.email}
                    </div>
                    <div className="text-slate-400 text-[10px] font-medium mt-0.5">
                      ID: {user.walletId}
                    </div>
                  </div>

                  {/* Role */}
                  <div className="w-24 flex-shrink-0 flex justify-center">
                    <div className={`px-3 py-[5px] rounded-[20px] border flex justify-center items-center ${getRoleColor(user.role)}`}>
                      <span className="text-[10px] font-bold uppercase tracking-wider">{user.role}</span>
                    </div>
                  </div>

                  {/* Subscription */}
                  <div className="w-28 flex-shrink-0 flex justify-center">
                    <div className={`px-3 py-[5px] rounded-[20px] bg-slate-50 border border-slate-200 flex justify-center items-center ${user.subscription === 'Free' ? 'text-slate-400' : 'text-indigo-600'}`}>
                      <span className="text-[10px] font-bold uppercase tracking-wider">{user.subscription}</span>
                    </div>
                  </div>

                  {/* No. of Bookings */}
                  <div className="w-20 text-slate-700 text-xs font-bold flex-shrink-0 flex justify-center">
                    {user.bookings}
                  </div>

                  {/* Wallet Balance */}
                  <div className="w-32 text-slate-900 text-xs font-bold flex-shrink-0 flex justify-center tabular-nums">
                    {formatCurrency(user.walletBalance.toString())}
                  </div>

                  {/* Host Earnings */}
                  <div className="w-32 text-emerald-600 text-xs font-bold flex-shrink-0 flex justify-center tabular-nums">
                    {formatCurrency(user.hostEarnings.toString())}
                  </div>

                  {/* KYC Status */}
                  <div className="w-32 flex-shrink-0 flex justify-center">
                    {renderKycBadge()}
                  </div>

                  {/* Account Status */}
                  <div className="w-24 flex-shrink-0 flex justify-center">
                    <div className={`px-3 py-[5px] rounded-[20px] border flex justify-center items-center ${
                      user.status === 'Active' 
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      <span className="text-[10px] font-bold uppercase tracking-wider">{user.status}</span>
                    </div>
                  </div>

                  {/* Last Activity */}
                  <div className="w-40 flex-shrink-0">
                    <div className="text-slate-500 text-[10px] font-medium truncate">
                      {user.lastActivity}
                    </div>
                  </div>

                  {/* Action Menu */}
                  <div className={`w-8 h-8 flex-shrink-0 relative ${openMenuId === user.id ? 'z-[60]' : 'z-50'}`}>
                    <button
                      onClick={() => setOpenMenuId(openMenuId === user.id ? null : user.id)}
                      className={`w-full h-full flex items-center justify-center rounded-lg border transition-all cursor-pointer shadow-sm ${
                        openMenuId === user.id 
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700' 
                          : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MdMoreVert className="w-5 h-5 text-current" />
                    </button>

                    {/* Dropdown Menu */}
                    {openMenuId === user.id && (
                      <div className={`absolute ${isLastItems ? 'bottom-full mb-2' : 'top-full mt-2'} right-0 bg-white rounded-xl border border-slate-100 shadow-2xl shadow-slate-200/60 z-50 p-1.5 w-52 animate-in fade-in zoom-in duration-200`}>
                        <div className="flex flex-col gap-0.5">
                          {/* View User Button */}
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setShowViewUserModal(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-indigo-50 hover:text-indigo-700 transition-all group cursor-pointer"
                          >
                            <MdPerson className="w-4.5 h-4.5 text-indigo-600 transition-colors" />
                            <div className="text-xs font-bold">View User</div>
                          </button>

                          {/* Send KYC Reminder Button */}
                          {user.kycStatus !== 'VERIFIED' && user.kycStatus !== 'APPROVED' && user.verified !== true && (
                            <button
                              onClick={() => {
                                handleSendKycReminder(user);
                                setOpenMenuId(null);
                              }}
                              disabled={sendingKycId === user.id}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-blue-50 hover:text-blue-700 transition-all group cursor-pointer text-blue-600 disabled:opacity-50"
                            >
                              {sendingKycId === user.id ? (
                                <svg className="w-4.5 h-4.5 animate-spin text-blue-600" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                                </svg>
                              ) : (
                                <svg className="w-4.5 h-4.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                </svg>
                              )}
                              <div className="text-xs font-bold">Prompt / Remind KYC</div>
                            </button>
                          )}

                          {/* Ban/Unban User Button */}
                          {user.status === 'Active' ? (
                            <button
                              onClick={() => {
                                setSelectedUser(user);
                                setShowBanModal(true);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-rose-50 hover:text-rose-700 transition-all group cursor-pointer"
                            >
                              <img src="/assets/icons/action-menu/close-x.svg" alt="Ban" className="w-4.5 h-4.5 opacity-70 group-hover:opacity-100 transition-all" />
                              <div className="text-xs font-bold">Ban User</div>
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to unban ${user.name}?`)) {
                                    handleUnbanUser(user.id);
                                }
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-emerald-50 hover:text-emerald-700 transition-all group cursor-pointer"
                            >
                              <svg className="w-4.5 h-4.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              <div className="text-xs font-bold">Unban User</div>
                            </button>
                          )}

                          {/* Flag User Button */}
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setShowFlagModal(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-slate-50 hover:text-slate-900 transition-all group cursor-pointer"
                          >
                            <img src="/assets/icons/action-menu/vuesax/linear/vuesax/linear/refresh-2.svg" alt="Flag" className="w-4.5 h-4.5 opacity-70 group-hover:opacity-100 transition-all" />
                            <div className="text-xs font-bold">Flag User</div>
                          </button>

                          <div className="my-1 border-t border-slate-50"></div>

                          {/* Host Application Button */}
                          {(user.role === 'Host' || user.hostApplicationStatus === 'PENDING') && (
                            <button
                              onClick={() => {
                                setSelectedUser(user);
                                setShowViewApplicationModal(true);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-indigo-50 hover:text-indigo-700 transition-all group cursor-pointer"
                            >
                              <svg className="w-4.5 h-4.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                              <div className="text-xs font-bold">Host Application</div>
                            </button>
                          )}

                          {/* Approve Host Button */}
                          {user.hostApplicationStatus === 'PENDING' && (
                            <button
                              onClick={() => {
                                setSelectedUser(user);
                                setShowApproveHostModal(true);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-emerald-50 hover:text-emerald-700 transition-all group cursor-pointer"
                            >
                              <svg className="w-4.5 h-4.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                              <div className="text-xs font-bold">Approve Host</div>
                            </button>
                          )}

                          {user.role === 'Host' && (
                            <button
                              onClick={() => {
                                handleRevokeHostAccess(user);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-rose-50 hover:text-rose-700 transition-all group cursor-pointer"
                            >
                              <svg className="w-4.5 h-4.5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                              </svg>
                              <div className="text-xs font-bold">Revoke Host Access</div>
                            </button>
                          )}

                          {/* Reject Host Button */}
                          {user.hostApplicationStatus === 'PENDING' && (
                            <button
                              onClick={() => {
                                setSelectedUser(user);
                                setShowRejectHostModal(true);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 hover:bg-rose-50 hover:text-rose-700 transition-all group cursor-pointer"
                            >
                              <svg className="w-4.5 h-4.5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <div className="text-xs font-bold">Reject Host</div>
                            </button>
                          )}

                          {/* Deactivate/Activate User Button */}
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setShowDeactivateModal(true);
                              setOpenMenuId(null);
                            }}
                            className={`w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 transition-all group cursor-pointer ${
                              user.status === 'Active' ? 'hover:bg-rose-50 hover:text-rose-700' : 'hover:bg-emerald-50 hover:text-emerald-700'
                            }`}
                          >
                            {user.status === 'Active' ? (
                              <>
                                <svg className="w-4.5 h-4.5 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                                </svg>
                                <div className="text-xs font-bold">Deactivate User</div>
                              </>
                            ) : (
                              <>
                                <svg className="w-4.5 h-4.5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <div className="text-xs font-bold">Activate User</div>
                              </>
                            )}
                          </button>

                          <div className="my-1 border-t border-slate-100"></div>

                          {/* Restrict / Restore Booking Privileges */}
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setShowRestrictBookingModal(true);
                              setOpenMenuId(null);
                            }}
                            className={`w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 transition-all group cursor-pointer ${
                              user.canBook === false ? 'hover:bg-emerald-50 hover:text-emerald-700' : 'hover:bg-rose-50 hover:text-rose-700'
                            }`}
                          >
                            <svg className={`w-4.5 h-4.5 ${user.canBook === false ? 'text-emerald-500' : 'text-rose-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              {user.canBook === false ? (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              ) : (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                              )}
                            </svg>
                            <div className="text-xs font-bold">
                              {user.canBook === false ? 'Restore Booking' : 'Restrict Booking'}
                            </div>
                          </button>

                          {/* Add to / Remove from Booking Whitelist */}
                          <button
                            onClick={() => {
                              handleToggleUserWhitelist(user);
                              setOpenMenuId(null);
                            }}
                            className={`w-full px-3 py-2 rounded-lg flex justify-start items-center gap-3 transition-all group cursor-pointer ${
                              user.bookingWhitelisted ? 'hover:bg-slate-100 text-amber-700' : 'hover:bg-amber-50 hover:text-amber-700'
                            }`}
                          >
                            <svg className="w-4.5 h-4.5 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                            <div className="text-xs font-bold">
                              {user.bookingWhitelisted ? 'Remove Whitelist' : 'Add to Whitelist'}
                            </div>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Empty State */}
        {paginatedUsers.length === 0 && (
          <div className="w-full py-12 flex flex-col justify-center items-center gap-4">
            <p className="text-neutral-500 text-base font-medium font-aeonik">No users found</p>
          </div>
        )}
      </div>

      {/* Pagination */}
      <div className="p-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 font-inter">
        <div className="flex items-center gap-3 text-sm text-slate-500 font-medium">
          <span>
            Showing {filteredUsers.length === 0 ? 0 : startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredUsers.length)} of {filteredUsers.length} users
          </span>
          <div className="flex items-center gap-1.5 ml-2">
            <span className="text-xs text-slate-400">Rows:</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className={`flex items-center gap-1 px-4 py-2 border border-slate-200 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              currentPage === 1 
                ? 'text-slate-300 border-slate-100 cursor-not-allowed' 
                : 'text-slate-600 bg-slate-50 hover:bg-slate-100'
            }`}
          >
            <MdArrowBack className="w-5 h-5" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          <span className="text-sm text-slate-500 font-medium whitespace-nowrap">
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className={`flex items-center gap-1 px-4 py-2 border border-slate-200 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              currentPage === totalPages
                ? 'text-slate-300 border-slate-100 cursor-not-allowed'
                : 'text-slate-600 bg-slate-50 hover:bg-slate-100'
            }`}
          >
            <span className="hidden sm:inline">Next</span>
            <MdArrowForward className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Ban User Modal */}
      {selectedUser && (
        <BanUserModal
          isOpen={showBanModal}
          onClose={() => setShowBanModal(false)}
          user={selectedUser}
        />
      )}

      {/* Flag User Modal */}
      {selectedUser && (
        <FlagUserModal
          isOpen={showFlagModal}
          onClose={() => setShowFlagModal(false)}
          user={selectedUser}
        />
      )}

      {/* Approve Host Modal */}
      {selectedUser && (
        <ApproveHostModal
          isOpen={showApproveHostModal}
          onClose={() => setShowApproveHostModal(false)}
          user={selectedUser}
          onApprove={handleApproveHost}
        />
      )}

      {/* Reject Host Modal */}
      {selectedUser && (
        <RejectHostModal
          isOpen={showRejectHostModal}
          onClose={() => setShowRejectHostModal(false)}
          user={selectedUser}
          onReject={handleRejectHost}
        />
      )}

      {/* View Host Application Modal */}
      {selectedUser && (
        <ViewHostApplicationModal
          isOpen={showViewApplicationModal}
          onClose={() => setShowViewApplicationModal(false)}
          user={selectedUser}
          onApprove={() => {
            setShowViewApplicationModal(false);
            setShowApproveHostModal(true);
          }}
          onReject={() => {
            setShowViewApplicationModal(false);
            setShowRejectHostModal(true);
          }}
        />
      )}

      {/* Deactivate/Activate User Modal */}
      {selectedUser && (
        <DeactivateUserModal
          isOpen={showDeactivateModal}
          onClose={() => setShowDeactivateModal(false)}
          user={selectedUser}
          onSuccess={fetchUsers}
        />
      )}

      <DeletionRequestsModal
        isOpen={!!deletionReview}
        focusUserId={deletionReview?.focusUserId}
        onClose={() => setDeletionReview(null)}
        onChanged={fetchUsers}
      />

      {/* View User Modal */}
      {selectedUser && (
        <ViewUserModal
          isOpen={showViewUserModal}
          onClose={() => setShowViewUserModal(false)}
          user={selectedUser}
          onSendKycReminder={handleSendKycReminder}
          sendingKycId={sendingKycId}
        />
      )}

      {/* Restrict / Restore Booking Modal */}
      {selectedUser && (
        <RestrictBookingModal
          isOpen={showRestrictBookingModal}
          onClose={() => setShowRestrictBookingModal(false)}
          user={selectedUser}
          onConfirm={handleConfirmRestrictBooking}
          loading={bookingActionLoading}
        />
      )}

      {/* KYC Reminder Notification Toast */}
      {kycToast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 text-sm font-semibold border backdrop-blur-sm animate-in slide-in-from-bottom-5 duration-300 ${
          kycToast.type === 'success' ? 'bg-slate-900 text-emerald-400 border-emerald-500/30' : 'bg-rose-950 text-rose-300 border-rose-500/30'
        }`}>
          {kycToast.type === 'success' ? (
            <svg className="w-5 h-5 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-5 h-5 text-rose-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )}
          <span>{kycToast.message}</span>
        </div>
      )}
    </div>
  );
};

export default UsersManagement;
