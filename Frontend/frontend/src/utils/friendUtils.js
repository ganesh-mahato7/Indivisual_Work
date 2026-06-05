export const getFriendshipLabel = (status, isRequester) => {
  if (!status) return 'Add Friend'
  if (status === 'accepted')  return 'Friends'
  if (status === 'blocked')   return 'Blocked'
  if (status === 'pending') {
    return isRequester ? 'Request Sent' : 'Accept Request'
  }
  return 'Add Friend'
}

export const canSendMessage = (friendship) => {
  if (!friendship) return true
  return friendship.status !== 'blocked'
}