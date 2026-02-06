import React from 'react';
import { X, User, Mail, Briefcase, MapPin, Building2, GraduationCap, Award, Tag } from 'lucide-react';

export default function IndProfile({ 
  isOpen, 
  onClose, 
  userProfile, 
  loading 
}) {
  if (!isOpen) return null;

  const profile = userProfile?.professionalProfile;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white z-10">
          <h2 className="text-xl font-semibold text-gray-900">User Profile</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-gray-500">Loading profile...</div>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {profile ? (
              <>
                {/* Profile Picture and Basic Info */}
                <div className="flex items-center gap-6">
                  {profile.image ? (
                    <img 
                      src={profile.image} 
                      alt="Profile" 
                      className="w-24 h-24 rounded-full object-cover border-2 border-gray-200"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-gray-200 flex items-center justify-center">
                      <User className="w-12 h-12 text-gray-400" />
                    </div>
                  )}
                  <div className="flex-1">
                    <h3 className="text-2xl font-semibold text-gray-900">
                      {profile.first_name} {profile.last_name}
                    </h3>
                    {profile.title && (
                      <p className="text-gray-600 text-lg mt-1">
                        {profile.title}
                      </p>
                    )}
                    <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                      {profile.company && (
                        <span className="flex items-center gap-1">
                          <Building2 className="w-4 h-4" />
                          {profile.company}
                        </span>
                      )}
                      {profile.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-4 h-4" />
                          {profile.location}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* About */}
                {profile.about && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">About</h3>
                    <p className="text-gray-700">{profile.about}</p>
                  </div>
                )}

                {/* Connect */}
                {profile.contact && (profile.contact.email || profile.contact.linkedin) && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3">Connect</h3>
                    <div className="space-y-3">
                      {profile.contact.linkedin && (
                        <div className="flex items-start gap-3">
                          <Briefcase className="w-5 h-5 text-gray-500" />
                          <div>
                            <p className="text-sm text-gray-600 mb-1">LinkedIn</p>
                            <a 
                              href={profile.contact.linkedin.startsWith('http') ? profile.contact.linkedin : `https://${profile.contact.linkedin}`}
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-sm text-blue-600 hover:underline"
                            >
                              {profile.contact.linkedin}
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Experience */}
                {profile.experience && profile.experience.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3">Experience</h3>
                    <div className="space-y-4">
                      {profile.experience.map((exp, idx) => (
                        <div key={idx} className="border-l-2 border-blue-500 pl-4">
                          <h4 className="font-semibold text-gray-900">{exp.role}</h4>
                          <p className="text-gray-700">{exp.company}</p>
                          <p className="text-sm text-gray-500">
                            {exp.duration}{exp.location ? ` • ${exp.location}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Education */}
                {profile.education && profile.education.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      <GraduationCap className="w-5 h-5" />
                      Education
                    </h3>
                    <div className="space-y-4">
                      {profile.education.map((edu, idx) => (
                        <div key={idx} className="border-l-2 border-green-500 pl-4">
                          <h4 className="font-semibold text-gray-900">{edu.degree}</h4>
                          <p className="text-gray-700">{edu.institution}</p>
                          <p className="text-sm text-gray-500">
                            {edu.duration}{edu.location ? ` • ${edu.location}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Awards */}
                {profile.awards && profile.awards.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      <Award className="w-5 h-5" />
                      Awards & Achievements
                    </h3>
                    <div className="space-y-3">
                      {profile.awards.map((award, idx) => (
                        award.title && (
                          <div key={idx} className="flex items-start gap-2 p-3 bg-yellow-50 rounded-lg">
                            <Award className="w-5 h-5 text-yellow-600 mt-1 flex-shrink-0" />
                            <div className="flex-1">
                              <div className="flex justify-between items-start">
                                <h4 className="font-semibold text-gray-900">{award.title}</h4>
                                {award.year && (
                                  <p className="text-sm text-gray-500">{award.year}</p>
                                )}
                              </div>
                              {award.description && (
                                <p className="text-sm text-gray-700 mt-1">{award.description}</p>
                              )}
                            </div>
                          </div>
                        )
                      ))}
                    </div>
                  </div>
                )}

                {/* Skills & Tags */}
                {profile.tags && profile.tags.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      <Tag className="w-5 h-5" />
                      Skills & Technologies
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {profile.tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1.5 bg-blue-100 text-blue-800 rounded-full text-sm font-medium"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Account Information - Moved to Last */}
                <div className="bg-gray-50 rounded-lg p-4 border-t-2 border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Account Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500">Username</p>
                      <p className="text-sm font-medium text-gray-900">{userProfile?.username || '—'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Email</p>
                      <p className="text-sm font-medium text-gray-900">{userProfile?.email || '—'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Role</p>
                      <p className="text-sm font-medium text-gray-900">{userProfile?.role || '—'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Booking Hours Remaining</p>
                      <p className="text-sm font-medium text-blue-600">
                        {userProfile?.bookingHoursRemaining || 0} hours
                      </p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 bg-gray-50 rounded-lg">
                <User className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-600">
                  This user hasn't completed their professional profile yet.
                </p>
              </div>
            )}
          </div>
        )}
        
        <div className="flex justify-end p-6 border-t border-gray-200 sticky bottom-0 bg-white">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}