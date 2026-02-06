import { useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import Sidebar from '../components/Sidebar';
import { Eye } from 'lucide-react';

function formatDate(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return value;
  }
}

export default function HelpDesk() {
  const [queries, setQueries] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedQuery, setSelectedQuery] = useState(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedQueryIds, setSelectedQueryIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [file, setFile] = useState(null);
  const [fileBase64, setFileBase64] = useState(null);

  const HELP_DESK_URL =
    'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/Helpdesk/GetAllHelpDesk';
  const HELP_DESK_UPDATE_URL =
    'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/Helpdesk/UpdateHelpDesk';
  const HELP_DESK_DELETE_URL =
    'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/Helpdesk/DeleteHelpDesk';
  const HELP_DESK_PRESIGNED_URL =
    'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/Helpdesk/GeneratePreSignedUrl';

  const getHelpDeskPreSignedUrls = async (files) => {
    const payload = {
      files: files.map((file) => ({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
      })),
    };

    const response = await fetch(HELP_DESK_PRESIGNED_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        acl: 'public-read',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error('Failed to generate pre-signed URLs for helpdesk');
    }

    const data = await response.json();
    return data.urls || data;
  };

  const uploadFileToS3WithPreSignedUrl = async (selectedFile, presignedUrl) => {
    const response = await fetch(presignedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': selectedFile.type || 'application/octet-stream',
        'x-amz-acl': 'public-read',
      },
      body: selectedFile,
    });

    if (!response.ok) {
      throw new Error('Failed to upload file to storage');
    }

    return presignedUrl.split('?')[0];
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      const base64 =
        typeof result === 'string' ? result.split(',')[1] || result : '';

      setFile(selected);
      setFileBase64(base64);
    };
    reader.readAsDataURL(selected);
  };

  const mapTicketToQuery = (ticket) => {
    if (!ticket) return null;

    const mongoId = ticket.mongo_id || ticket._id;
    const customer = ticket.customer || {};
    const image = ticket.image || null;
    const attachment = ticket.attachment || null;
    const admin_image = ticket.admin_image || null;
    const admin_attachment = ticket.admin_attachment || null;

    return {
      id: mongoId || ticket.id,
      mongo_id: mongoId,
      subject: ticket.category === 'Other' && ticket.otherCategory ? ticket.otherCategory : ticket.category || ticket.subject || ticket.type,
      message: ticket.description || ticket.question,
      question: ticket.question,
      description: ticket.description,
      fromName: customer.name,
      fromEmail: customer.email,
      createdAt: ticket.createdAt,
      status: (ticket.status || '').toLowerCase() === 'resolved' ? 'resolved' : 'pending',
      answer: ticket.answer || '',
      image,
      attachment,
      admin_image,
      admin_attachment,
      raw: ticket,
    };
  };

  const fetchQueries = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(HELP_DESK_URL, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to fetch help desk tickets');
      }

      const data = await response.json();
      const tickets = Array.isArray(data)
        ? data
        : data.tickets || data.data || [];

      const mapped = tickets
        .map(mapTicketToQuery)
        .filter(Boolean);

      setQueries(mapped);
    } catch (err) {
      console.error('Error fetching help desk tickets:', err);
      setError('Failed to load help desk tickets');
    } finally {
      setLoading(false);
    }
  };

  const updateTicket = async (mongoId, answer, status, description, category) => {
    if (!mongoId) return null;
    try {
      const payload = {
        mongo_id: mongoId,
        answer,
        status,
      };

      if (description !== undefined) {
        payload.description = description;
      }
      if (category !== undefined) {
        payload.category = category;
      }

      // Handle admin image upload via pre-signed URL
      let adminImageUrl = null;
      let adminImageName = null;
      let adminAttachmentUrl = null;
      let adminAttachmentName = null;

      if (file && file.type.startsWith('image/')) {
        // Get pre-signed URL for image
        const preSignedData = await getHelpDeskPreSignedUrls([file]);
        if (preSignedData && preSignedData[0] && preSignedData[0].uploadURL) {
          // Upload image to S3
          await uploadFileToS3WithPreSignedUrl(file, preSignedData[0].uploadURL);
          adminImageUrl = preSignedData[0].publicURL || preSignedData[0].uploadURL.split('?')[0];
          adminImageName = file.name;
        }
      } else if (file) {
        // Get pre-signed URL for attachment
        const preSignedData = await getHelpDeskPreSignedUrls([file]);
        if (preSignedData && preSignedData[0] && preSignedData[0].uploadURL) {
          // Upload attachment to S3
          await uploadFileToS3WithPreSignedUrl(file, preSignedData[0].uploadURL);
          adminAttachmentUrl = preSignedData[0].publicURL || preSignedData[0].uploadURL.split('?')[0];
          adminAttachmentName = file.name;
        }
      }

      // Add admin upload URLs to payload if they exist
      if (adminImageUrl) {
        payload.adminImageUrl = adminImageUrl;
        payload.adminImageName = adminImageName;
      }
      if (adminAttachmentUrl) {
        payload.adminAttachmentUrl = adminAttachmentUrl;
        payload.adminAttachmentName = adminAttachmentName;
      }

      const response = await fetch(HELP_DESK_UPDATE_URL, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to update ticket');
      }

      const result = await response.json();
      const updatedTicket = result.ticket_details || result;
      return mapTicketToQuery(updatedTicket);
    } catch (err) {
      console.error('Error updating ticket:', err);
      return null;
    }
  };

  const deleteTicket = async (mongoId) => {
    if (!mongoId) return false;
    try {
      const response = await fetch(HELP_DESK_DELETE_URL, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        // Backend expects an 'id' field in the body
        body: JSON.stringify({ id: mongoId }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to delete ticket');
      }

      return true;
    } catch (err) {
      console.error('Error deleting ticket:', err);
      return false;
    }
  };

  useEffect(() => {
    fetchQueries();
  }, []);

  const filteredQueries = queries.filter(q => {
    const matchesSearch =
      !search.trim() ||
      q.subject.toLowerCase().includes(search.toLowerCase()) ||
      q.fromName.toLowerCase().includes(search.toLowerCase()) ||
      (q.fromEmail || '').toLowerCase().includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === 'all' ? true : q.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const openQuery = (query) => {
    setSelectedQuery(query);
    setAnswerDraft(query.answer || '');
    setFile(null);
    setFileBase64(null);
  };

  const closeQuery = () => {
    setSelectedQuery(null);
    setAnswerDraft('');
    setFile(null);
    setFileBase64(null);
  };

  const handleSaveAnswer = () => {
    if (!selectedQuery) return;

    // Enforce one-time admin answer: if this ticket already has an answer,
    // do not allow resubmission. User-uploaded images should NOT lock this.
    const alreadyHasAnswer = Boolean(
      selectedQuery.answer || selectedQuery.raw?.answer
    );
    if (alreadyHasAnswer) {
      return;
    }
    // Optimistically update local answer
    setQueries(prev => prev.map(q =>
      q.id === selectedQuery.id ? { ...q, answer: answerDraft } : q
    ));

    // When submitting an answer, treat this as resolving the ticket by default
    // Backend expects lowercase enum values like 'resolved' / 'unresolved'
    const newStatus = 'resolved';
    const description = selectedQuery.description || selectedQuery.raw?.description;
    const category = selectedQuery.raw?.category || selectedQuery.subject;

    updateTicket(
      selectedQuery.mongo_id,
      answerDraft,
      newStatus,
      description,
      category
    ).then(
      (updatedFromServer) => {
        if (!updatedFromServer) return;

        setQueries(prev => prev.map(q =>
          q.id === updatedFromServer.id ? updatedFromServer : q
        ));
        setSelectedQuery(updatedFromServer);

        setTimeout(() => {
          closeQuery();
        }, 2000);
      }
    );
  };

  const handleToggleResolvedFromModal = () => {
    if (!selectedQuery) return;
    const currentRawStatus = (selectedQuery.raw?.status || '').toLowerCase();
    // Toggle between resolved and unresolved for the backend
    const newStatusRaw = currentRawStatus === 'resolved' ? 'unresolved' : 'resolved';

    // Normalize to UI status: 'resolved' vs 'pending' (treat 'unresolved' as 'pending')
    const newUiStatus = newStatusRaw === 'resolved' ? 'resolved' : 'pending';

    const updatedLocal = {
      ...selectedQuery,
      status: newUiStatus,
      answer: answerDraft,
      raw: {
        ...(selectedQuery.raw || {}),
        status: newStatusRaw,
      },
    };
    setQueries(prev => prev.map(q => (q.id === updatedLocal.id ? updatedLocal : q)));
    setSelectedQuery(updatedLocal);

    const description = selectedQuery.description || selectedQuery.raw?.description;
    const category = selectedQuery.raw?.category || selectedQuery.subject;

    updateTicket(
      selectedQuery.mongo_id,
      answerDraft,
      newStatusRaw,
      description,
      category
    ).then(
      (updatedFromServer) => {
        if (!updatedFromServer) return;
        setQueries(prev => prev.map(q =>
          q.id === updatedFromServer.id ? updatedFromServer : q
        ));
        setSelectedQuery(updatedFromServer);
      }
    );
  };

  const handleToggleStatus = (id) => {
    setQueries(prev => prev.map(q => {
      if (q.id !== id) return q;
      const newStatus = q.status === 'resolved' ? 'unresolved' : 'resolved';
      const updated = { ...q, status: newStatus };
      if (selectedQuery && selectedQuery.id === id) {
        setSelectedQuery(prev => prev ? { ...prev, status: newStatus } : prev);
      }
      return updated;
    }));
  };

  const handleDeleteQuery = (id) => {
    const target = queries.find(q => q.id === id);
    const mongoId = target?.mongo_id;

    if (!mongoId) {
      setQueries(prev => prev.filter(q => q.id !== id));
      if (selectedQuery && selectedQuery.id === id) {
        closeQuery();
      }
      return;
    }

    deleteTicket(mongoId).then((success) => {
      if (!success) return;
      setQueries(prev => prev.filter(q => q.id !== id));
      if (selectedQuery && selectedQuery.id === id) {
        closeQuery();
      }
    });
  };

  const handleBulkToggle = () => {
    setBulkMode(prev => !prev);
    setSelectedQueryIds([]);
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedQueryIds(filteredQueries.map(q => q.id));
    } else {
      setSelectedQueryIds([]);
    }
  };

  const handleSelectQuery = (id) => {
    setSelectedQueryIds(prev =>
      prev.includes(id) ? prev.filter(qId => qId !== id) : [...prev, id]
    );
  };

  const handleBulkResolve = () => {
    if (!selectedQueryIds.length) return;

    const targets = queries.filter(q => selectedQueryIds.includes(q.id));

    // Optimistically update UI
    setQueries(prev => prev.map(q =>
      selectedQueryIds.includes(q.id) ? { ...q, status: 'resolved', raw: { ...(q.raw || {}), status: 'resolved' } } : q
    ));
    if (selectedQuery && selectedQueryIds.includes(selectedQuery.id)) {
      setSelectedQuery(prev => prev ? { ...prev, status: 'resolved', raw: { ...(prev.raw || {}), status: 'resolved' } } : prev);
    }

    // Call backend for each selected ticket
    Promise.all(
      targets.map((q) => {
        const description = q.description || q.raw?.description;
        const category = q.raw?.category || q.subject;
        return updateTicket(q.mongo_id, q.answer || '', 'resolved', description, category);
      })
    ).finally(() => {
      setSelectedQueryIds([]);
      setBulkMode(false);
    });
  };

  const handleBulkUnresolve = () => {
    if (!selectedQueryIds.length) return;

    const targets = queries.filter(q => selectedQueryIds.includes(q.id));

    // Optimistically update UI (treat unresolved as pending in UI)
    setQueries(prev => prev.map(q =>
      selectedQueryIds.includes(q.id) ? { ...q, status: 'pending', raw: { ...(q.raw || {}), status: 'unresolved' } } : q
    ));
    if (selectedQuery && selectedQueryIds.includes(selectedQuery.id)) {
      setSelectedQuery(prev => prev ? { ...prev, status: 'pending', raw: { ...(prev.raw || {}), status: 'unresolved' } } : prev);
    }

    Promise.all(
      targets.map((q) => {
        const description = q.description || q.raw?.description;
        const category = q.raw?.category || q.subject;
        return updateTicket(q.mongo_id, q.answer || '', 'unresolved', description, category);
      })
    ).finally(() => {
      setSelectedQueryIds([]);
      setBulkMode(false);
    });
  };

  const handleBulkDelete = () => {
    if (!selectedQueryIds.length) return;

    const targets = queries.filter(q => selectedQueryIds.includes(q.id));

    // Optimistic UI update
    setQueries(prev => prev.filter(q => !selectedQueryIds.includes(q.id)));
    if (selectedQuery && selectedQueryIds.includes(selectedQuery.id)) {
      closeQuery();
    }

    Promise.all(targets.map(q => deleteTicket(q.mongo_id))).finally(() => {
      setSelectedQueryIds([]);
      setBulkMode(false);
    });
  };

  const handleExportCsv = () => {
    // Decide which queries to export:
    // - If some are selected, export only those
    // - Otherwise, export the currently filtered (search + status) list
    const exportSource = selectedQueryIds.length
      ? queries.filter((q) => selectedQueryIds.includes(q.id))
      : filteredQueries;

    // Include more detailed information from the API-mapped ticket
    const header = [
      'Subject (Category)',
      'Question',
      'Description',
      'Customer',
      'Email',
      'Status',
      'Received on',
      'Answer',
    ];

    const rows = exportSource.map((q) => [
      q.subject || '',
      q.question || q.message || '',
      q.description || q.message || '',
      q.fromName || '',
      q.fromEmail || '',
      q.status || '',
      formatDate(q.createdAt) || '',
      (q.answer || '').replace(/\s+/g, ' ').trim(),
    ]);

    const csvContent = [header, ...rows]
      .map(row => row.join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `helpdesk-queries-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    let y = 15;

    doc.setFontSize(16);
    doc.text('Help Desk queries', 10, y);
    y += 8;

    doc.setFontSize(11);
    const maxWidth = 180;

    const exportSource = selectedQueryIds.length
      ? queries.filter((q) => selectedQueryIds.includes(q.id))
      : filteredQueries;

    exportSource.forEach((q, index) => {
      const subject = q.subject || '';
      const questionText = q.question || q.message || '';
      const descriptionText = q.description || q.message || '';
      const statusLabel = q.status === 'resolved' ? 'resolved' : 'pending';

      const header = `#${index + 1} ${subject}`;
      const meta = `From: ${q.fromName} <${q.fromEmail}> | Status: ${statusLabel} | Received: ${formatDate(q.createdAt)}`;
      const question = `Question: ${questionText}`;
      const description = `Description: ${descriptionText}`;
      const answer = `Answer: ${q.answer || '-'}`;

      [header, meta, question, description, answer].forEach((line) => {
        const lines = doc.splitTextToSize(line, maxWidth);
        lines.forEach((textLine) => {
          if (y > 280) {
            doc.addPage();
            y = 20;
          }
          doc.text(textLine, 10, y);
          y += 6;
        });
      });

      y += 4;
    });

    doc.save(`helpdesk-queries-${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar currentPath="/help-desk" />
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto bg-gray-50">
          <div className="px-8 py-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-2xl font-semibold text-gray-900">Help Desk</h1>
                <p className="text-sm text-gray-500 mt-1">All support queries from users</p>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              {loading && (
                <div className="px-6 py-4 border-b border-gray-100 text-sm text-gray-500">
                  Loading help desk tickets...
                </div>
              )}
              {error && (
                <div className="px-6 py-4 border-b border-red-100 text-sm text-red-600 bg-red-50">
                  {error}
                </div>
              )}
              <div className="p-5 border-b border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      type="text"
                      placeholder="Search by subject or customer..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-10 pr-4 py-2.5 w-96 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-gray-600">Status</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="all">All</option>
                      <option value="pending">Pending</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleBulkToggle}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md border ${
                        bulkMode
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      {bulkMode ? 'Exit bulk actions' : 'Bulk actions'}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <button
                      onClick={() => setShowExportMenu(prev => !prev)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                        <path d="M9 2v10m0 0L6 9m3 3l3-3M3 13v1.5A1.5 1.5 0 004.5 16h9a1.5 1.5 0 001.5-1.5V13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      Export
                    </button>
                    {showExportMenu && (
                      <div className="absolute right-0 mt-2 w-44 bg-white rounded-md shadow-lg border border-gray-200 z-10">
                        <div className="py-1">
                          <button
                            onClick={() => { setShowExportMenu(false); handleExportPdf(); }}
                            className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                          >
                            Export as PDF
                          </button>
                          <button
                            onClick={() => { setShowExportMenu(false); handleExportCsv(); }}
                            className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                          >
                            Export as CSV
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {bulkMode && (
                <div className="px-6 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between text-sm">
                  <div className="text-gray-700">
                    <span className="font-medium">{selectedQueryIds.length}</span> selected
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleBulkResolve}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-green-600 text-green-700 hover:bg-green-50"
                    >
                      Mark as resolved
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkUnresolve}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-yellow-500 text-yellow-700 hover:bg-yellow-50"
                    >
                      Mark as unresolved
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDelete}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-red-600 text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}

              {loading && (
                <div className="text-center py-12">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  <p className="mt-2 text-gray-500">Loading queries...</p>
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                  <p className="font-medium">Error loading queries</p>
                  <p className="text-sm">{error}</p>
                  <button 
                    onClick={fetchQueries}
                    className="mt-2 text-sm text-red-600 underline hover:text-red-800"
                  >
                    Try again
                  </button>
                </div>
              )}

              {!loading && !error && (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {bulkMode && (
                            <input
                              type="checkbox"
                              onChange={handleSelectAll}
                              checked={
                                filteredQueries.length > 0 &&
                                selectedQueryIds.length === filteredQueries.map(q => q.id).length
                              }
                              className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                            />
                          )}
                        </th>
                        <th className="px-2 py-3.5 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Subject</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Customer</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Status</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Received on</th>
                        <th className="px-6 py-3.5 w-12"></th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredQueries.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="px-6 py-8 text-center text-gray-500 text-sm">
                            No queries found
                          </td>
                        </tr>
                      ) : (
                        filteredQueries.map((q) => (
                          <tr
                            key={q.id}
                            className="hover:bg-gray-50 cursor-pointer"
                            onClick={() => openQuery(q)}
                          >
                            <td className="px-6 py-4">
                              {bulkMode && (
                                <input
                                  type="checkbox"
                                  checked={selectedQueryIds.includes(q.id)}
                                  onChange={(e) => {
                                    e.stopPropagation();
                                    handleSelectQuery(q.id);
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                />
                              )}
                            </td>
                            <td className="px-2 py-4">
                              <div className="text-sm font-semibold text-gray-900 line-clamp-1">
                                {q.subject || '—'}
                              </div>
                              <div className="text-xs text-gray-500 mt-1 line-clamp-1">{q.message}</div>
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-700">
                              <div className="font-medium text-gray-900">{q.fromName}</div>
                              <div className="text-xs text-gray-500">{q.fromEmail}</div>
                            </td>
                            <td className="px-6 py-4">
                              {q.answer ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                  <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                                    <circle cx="4" cy="4" r="3" />
                                  </svg>
                                  Responded
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                                    <path d="M6 3v3m0 2h.01M11 6A5 5 0 111 6a5 5 0 0110 0z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                  </svg>
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-700">{formatDate(q.createdAt)}</td>
                            <td className="px-6 py-4 text-right">
                              <div className="relative">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveDropdown(activeDropdown === q.id ? null : q.id);
                                  }}
                                  className="text-gray-400 hover:text-gray-600 p-1"
                                >
                                  <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                                    <circle cx="10" cy="4" r="1.5" />
                                    <circle cx="10" cy="10" r="1.5" />
                                    <circle cx="10" cy="16" r="1.5" />
                                  </svg>
                                </button>
                                {activeDropdown === q.id && (
                                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-20">
                                    <div className="py-1">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteQuery(q.id);
                                          setActiveDropdown(null);
                                        }}
                                        className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-50"
                                      >
                                        Delete query
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </main>

        {selectedQuery && (
          <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Query details</h2>
                  <p className="text-sm text-gray-500 mt-1">From {selectedQuery.fromName} · {formatDate(selectedQuery.createdAt)}</p>
                </div>
                <button
                  onClick={closeQuery}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                    <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>

              <div className="px-6 py-5 space-y-6">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-gray-500">Customer</div>
                    <div className="text-gray-900 font-medium">{selectedQuery.fromName}</div>
                    <div className="text-xs text-gray-500">{selectedQuery.fromEmail}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">Status</div>
                    <div className="mt-1">
                      {selectedQuery.answer ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                            <circle cx="4" cy="4" r="3" />
                          </svg>
                          Responded
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M6 3v3m0 2h.01M11 6A5 5 0 111 6a5 5 0 0110 0z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                          Pending
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">Question</h3>
                    {selectedQuery.subject && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {selectedQuery.subject}
                      </span>
                    )}
                  </div>
                  <div className="border border-gray-200 rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-800 whitespace-pre-line">
                    {selectedQuery.question || selectedQuery.message}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Question Description</h3>
                  <div className="border border-gray-200 rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-800 whitespace-pre-line">
                    {selectedQuery.description || selectedQuery.message}
                  </div>
                </div>

                {selectedQuery.image && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">User attachment</h3>
                    <div className="border border-gray-200 rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-800">
                      <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-600">
                          {(() => {
                            const fileName = selectedQuery.image.split('/').pop();
                            return `File: ${fileName}`;
                          })()}
                        </div>
                        <a
                          href={selectedQuery.image}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="w-3 h-3" />
                          Preview here
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {selectedQuery.attachment && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">User attachment</h3>
                    <div className="border border-gray-200 rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-800">
                      <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-600">
                          {(() => {
                            const fileName = selectedQuery.attachment.split('/').pop();
                            return `File: ${fileName}`;
                          })()}
                        </div>
                        <a
                          href={selectedQuery.attachment}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="w-3 h-3" />
                          Preview here
                        </a>
                      </div>
                    </div>
                  </div>
                )}


                {(() => {
                  const alreadyHasAnswer = Boolean(
                    selectedQuery.answer || selectedQuery.raw?.answer
                  );
                  const isAnswerLocked = alreadyHasAnswer;

                  return (
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Your answer</h3>
                  <textarea
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    placeholder="Type your reply to the user here..."
                    disabled={isAnswerLocked}
                    className={`w-full min-h-[120px] px-3 py-2 border rounded-md text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      isAnswerLocked ? 'bg-gray-100 border-gray-200 cursor-not-allowed' : 'border-gray-300'
                    }`}
                  />
                  {!isAnswerLocked && (
                    <div className="mt-3 flex flex-col gap-1">
                      <label className="text-xs font-medium text-gray-700">
                        Attachment (optional)
                      </label>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleFileChange}
                        className="block w-full text-xs text-gray-700 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border file:border-gray-300 file:text-xs file:font-medium file:bg-white file:text-gray-700 hover:file:bg-gray-50"
                      />
                      {file && (
                        <div className="text-[11px] text-gray-600 mt-1">
                          Selected file: <span className="font-medium break-all">{file.name}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                  );
                })()}

                {selectedQuery.admin_image && (
                  <div className="mt-4">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Your uploaded image</h3>
                    <div className="border border-gray-200 rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-800">
                      <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-600">
                          {(() => {
                            const fileName = selectedQuery.admin_image.split('/').pop();
                            return `File: ${fileName}`;
                          })()}
                        </div>
                        <a
                          href={selectedQuery.admin_image}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="w-3 h-3" />
                          Preview here
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {selectedQuery.admin_attachment && (
                  <div className="mt-4">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Your uploaded attachment</h3>
                    <div className="border border-gray-200 rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-800">
                      <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-600">
                          {(() => {
                            const fileName = selectedQuery.admin_attachment.split('/').pop();
                            return `File: ${fileName}`;
                          })()}
                        </div>
                        <a
                          href={selectedQuery.admin_attachment}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="w-3 h-3" />
                          Preview here
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end items-center mt-4 pt-4 border-t border-gray-200">
                  <div className="flex space-x-3">
                    <button
                      onClick={closeQuery}
                      className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                    >
                      Close
                    </button>
                    <button
                      onClick={handleSaveAnswer}
                      disabled={Boolean(selectedQuery.answer || selectedQuery.raw?.answer)}
                      className={`px-4 py-2 text-sm font-medium rounded-md ${
                        selectedQuery.answer || selectedQuery.raw?.answer
                          ? 'bg-blue-300 text-white cursor-not-allowed'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      Submit
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}